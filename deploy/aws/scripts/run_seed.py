import subprocess
import json
import time
import sys

def run_ssm(instance_id, commands, timeout=300):
    params = json.dumps({"commands": commands})
    res = subprocess.run([
        "aws", "ssm", "send-command",
        "--instance-ids", instance_id,
        "--document-name", "AWS-RunShellScript",
        "--parameters", params,
        "--output", "json"
    ], capture_output=True, text=True)

    if res.returncode != 0:
        print(f"Error: {res.stderr}")
        return False, res.stderr

    data = json.loads(res.stdout)
    cmd_id = data["Command"]["CommandId"]

    start = time.time()
    while time.time() - start < timeout:
        time.sleep(3)
        inv = subprocess.run([
            "aws", "ssm", "get-command-invocation",
            "--command-id", cmd_id,
            "--instance-id", instance_id,
            "--output", "json"
        ], capture_output=True, text=True)

        if inv.returncode == 0:
            inv_data = json.loads(inv.stdout)
            status = inv_data.get("Status")
            if status in ["Success", "Failed", "TimedOut", "Cancelled"]:
                out = inv_data.get("StandardOutputContent", "")
                err = inv_data.get("StandardErrorContent", "")
                print(f"[{instance_id}] Status: {status}")
                if out:
                    print(f"STDOUT:\n{out}")
                if err:
                    print(f"STDERR:\n{err}")
                return status == "Success", out

    return False, "Timed out"

if __name__ == "__main__":
    inst = "i-0947903704062f072"
    cmds = [
        "mkdir -p /data/seeds",
        "cp /tmp/places_seed.json/places_seed.json /data/seeds/places_seed.json || aws s3 cp s3://couplelifeai-frontend-2ded3422/seeds/places_seed.json /data/seeds/places_seed.json",
        "ls -lh /data/seeds/places_seed.json",
        "docker run --rm -v /data/seeds/places_seed.json:/tmp/places.json --env-file /etc/couplelife/backend.env YOUR_AWS_ACCOUNT_ID.dkr.ecr.ap-southeast-1.amazonaws.com/couplelife-backend:latest python scripts/seed_places.py --seed-file /tmp/places.json",
        "docker restart couplelife-backend",
        "sleep 5",
        "curl -f http://localhost:8080/api/v1/health && echo VERIFIED_HEALTH"
    ]
    ok, _ = run_ssm(inst, cmds, timeout=240)
    sys.exit(0 if ok else 1)
