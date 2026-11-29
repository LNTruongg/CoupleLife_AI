import subprocess
import json
import time
import sys

def run_ssm(instance_id, commands, timeout=180):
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
        "grep -q 'ENABLE_PRODUCTION_ROUTE_PROXY' /etc/couplelife/backend.env || echo 'ENABLE_PRODUCTION_ROUTE_PROXY=true' >> /etc/couplelife/backend.env",
        "cat /etc/couplelife/backend.env | grep PROXY",
        "aws ecr get-login-password --region ap-southeast-1 | docker login --username AWS --password-stdin YOUR_AWS_ACCOUNT_ID.dkr.ecr.ap-southeast-1.amazonaws.com",
        "docker pull YOUR_AWS_ACCOUNT_ID.dkr.ecr.ap-southeast-1.amazonaws.com/couplelife-backend:latest",
        "docker pull YOUR_AWS_ACCOUNT_ID.dkr.ecr.ap-southeast-1.amazonaws.com/couplelife-frontend:latest",
        "docker stop frontend backend || true",
        "docker rm frontend backend || true",
        "docker network create couplelife-net || true",
        "docker run -d --name backend --network couplelife-net --restart always --env-file /etc/couplelife/backend.env YOUR_AWS_ACCOUNT_ID.dkr.ecr.ap-southeast-1.amazonaws.com/couplelife-backend:latest",
        "docker run -d --name frontend --network couplelife-net --restart always -p 8080:80 YOUR_AWS_ACCOUNT_ID.dkr.ecr.ap-southeast-1.amazonaws.com/couplelife-frontend:latest",
        "sleep 5",
        "docker ps",
        "echo 'Testing route calculation on backend...'",
        "curl -s -X POST http://localhost:8080/api/v1/routes -H 'Content-Type: application/json' -d '{\"origin\":{\"latitude\":10.7769,\"longitude\":106.7009},\"destination\":{\"latitude\":10.7725,\"longitude\":106.6980}}' | head -c 300 && echo ''",
        "echo '=== RESTART COMPLETED ==='"
    ]
    ok, _ = run_ssm(inst, cmds, timeout=120)
    sys.exit(0 if ok else 1)
