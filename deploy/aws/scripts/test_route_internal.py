import subprocess
import json
import time
import sys

def run_ssm(instance_id, commands, timeout=60):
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
        time.sleep(2)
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
                    print(f"STDOUT:\n{out[:400]}")
                if err:
                    print(f"STDERR:\n{err}")
                return status == "Success", out

    return False, "Timed out"

if __name__ == "__main__":
    inst = "i-07ca8ca1e7eb4be99"
    cmds = [
        "TOKEN=$(awk -F= '/INTERNAL_API_SECRET/ {print $2}' /etc/couplelife/ai-service.env)",
        "echo Token length: ${#TOKEN}",
        "curl -s -X POST http://localhost:8000/api/internal/route -H 'Content-Type: application/json' -H \"X-Internal-Token: ${TOKEN}\" -d '{\"origin\":{\"latitude\":10.7769,\"longitude\":106.7009},\"destination\":{\"latitude\":10.7725,\"longitude\":106.6980}}'"
    ]
    ok, _ = run_ssm(inst, cmds, timeout=30)
    sys.exit(0 if ok else 1)
