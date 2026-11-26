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
        print(f"Error sending SSM command: {res.stderr}")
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
                    print(f"STDOUT:\n{out}")
                if err:
                    print(f"STDERR:\n{err}")
                return status == "Success", out

    print(f"[{instance_id}] Timed out waiting for command {cmd_id}")
    return False, "Timed out"

if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python remote_exec.py <instance_id> <command>")
        sys.exit(1)
    inst = sys.argv[1]
    cmd = sys.argv[2:]
    ok, _ = run_ssm(inst, cmd)
    sys.exit(0 if ok else 1)
