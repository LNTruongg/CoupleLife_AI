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
    inst_backend = "i-0947903704062f072"
    inst_ai = "i-07ca8ca1e7eb4be99"
    
    print("=== CHECKING BACKEND & FRONTEND LOGS ===")
    run_ssm(inst_backend, [
        "docker logs frontend --tail 50",
        "docker logs backend --tail 50"
    ])
    
    print("=== CHECKING AI SERVICE LOGS ===")
    run_ssm(inst_ai, [
        "docker logs ai-service --tail 50"
    ])
