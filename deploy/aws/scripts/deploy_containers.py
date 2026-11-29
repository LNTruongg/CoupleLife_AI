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
        print(f"Error sending SSM command to {instance_id}: {res.stderr}")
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

    print(f"[{instance_id}] Timed out waiting for command {cmd_id}")
    return False, "Timed out"

def deploy_ai_service():
    print("\n=== [1/2] Deploying AI Service on i-07ca8ca1e7eb4be99 ===")
    inst = "i-07ca8ca1e7eb4be99"
    cmds = [
        "aws ecr get-login-password --region ap-southeast-1 | docker login --username AWS --password-stdin YOUR_AWS_ACCOUNT_ID.dkr.ecr.ap-southeast-1.amazonaws.com",
        "mkdir -p /etc/couplelife",
        "SECRETS_JSON=$(aws secretsmanager get-secret-value --region ap-southeast-1 --secret-id couplelife/production/ai-service --query SecretString --output text)",
        "echo \"PORT=8000\" > /etc/couplelife/ai-service.env",
        "echo \"EMBED_PROVIDER=cloudflare\" >> /etc/couplelife/ai-service.env",
        "echo \"AI_PROVIDER=groq\" >> /etc/couplelife/ai-service.env",
        "echo \"INTERNAL_API_SECRET=$(echo \"$SECRETS_JSON\" | jq -r .INTERNAL_API_SECRET)\" >> /etc/couplelife/ai-service.env",
        "echo \"CLOUDFLARE_ACCOUNT_ID=$(echo \"$SECRETS_JSON\" | jq -r .CLOUDFLARE_ACCOUNT_ID)\" >> /etc/couplelife/ai-service.env",
        "echo \"CLOUDFLARE_API_TOKEN=$(echo \"$SECRETS_JSON\" | jq -r .CLOUDFLARE_API_TOKEN)\" >> /etc/couplelife/ai-service.env",
        "echo \"GROQ_API_KEY=$(echo \"$SECRETS_JSON\" | jq -r .GROQ_API_KEY)\" >> /etc/couplelife/ai-service.env",
        "echo \"GROQ_MODEL=openai/gpt-oss-20b\" >> /etc/couplelife/ai-service.env",
        "chmod 600 /etc/couplelife/ai-service.env",
        "docker pull YOUR_AWS_ACCOUNT_ID.dkr.ecr.ap-southeast-1.amazonaws.com/couplelife-ai-service:latest",
        "docker stop couplelife-ai-service || true",
        "docker rm couplelife-ai-service || true",
        "docker run -d --name couplelife-ai-service --restart always --env-file /etc/couplelife/ai-service.env -p 8000:8000 YOUR_AWS_ACCOUNT_ID.dkr.ecr.ap-southeast-1.amazonaws.com/couplelife-ai-service:latest",
        "sleep 5",
        "curl -f http://localhost:8000/health && echo AI_SERVICE_HEALTH_OK"
    ]
    return run_ssm(inst, cmds, timeout=240)

def deploy_backend():
    print("\n=== [2/2] Deploying Backend on i-0947903704062f072 ===")
    inst = "i-0947903704062f072"
    cmds = [
        "aws ecr get-login-password --region ap-southeast-1 | docker login --username AWS --password-stdin YOUR_AWS_ACCOUNT_ID.dkr.ecr.ap-southeast-1.amazonaws.com",
        "mkdir -p /etc/couplelife",
        "SECRETS_JSON=$(aws secretsmanager get-secret-value --region ap-southeast-1 --secret-id couplelife/production/backend --query SecretString --output text)",
        "echo \"PORT=8080\" > /etc/couplelife/backend.env",
        "echo \"ENV=production\" >> /etc/couplelife/backend.env",
        "echo \"SECRET_KEY=$(echo \"$SECRETS_JSON\" | jq -r .SECRET_KEY)\" >> /etc/couplelife/backend.env",
        "echo \"INTERNAL_TOKEN=$(echo \"$SECRETS_JSON\" | jq -r .INTERNAL_TOKEN)\" >> /etc/couplelife/backend.env",
        "echo \"DATABASE_URL=$(echo \"$SECRETS_JSON\" | jq -r .DATABASE_URL)\" >> /etc/couplelife/backend.env",
        "echo \"AI_SERVICE_URL=$(echo \"$SECRETS_JSON\" | jq -r .AI_SERVICE_URL)\" >> /etc/couplelife/backend.env",
        "echo \"ENABLE_LOCAL_ROUTE_PROXY=true\" >> /etc/couplelife/backend.env",
        "echo \"ENABLE_LOCAL_ROUTE_POI_PROXY=true\" >> /etc/couplelife/backend.env",
        "echo \"ENABLE_LOCAL_MULTI_WAYPOINT_PROXY=true\" >> /etc/couplelife/backend.env",
        "echo \"ENABLE_LOCAL_ITINERARY_REFINE_PROXY=true\" >> /etc/couplelife/backend.env",
        "echo \"CORS_ORIGINS=$(echo \"$SECRETS_JSON\" | jq -r .CORS_ORIGINS)\" >> /etc/couplelife/backend.env",
        "chmod 600 /etc/couplelife/backend.env",
        "docker pull YOUR_AWS_ACCOUNT_ID.dkr.ecr.ap-southeast-1.amazonaws.com/couplelife-backend:latest",
        "echo '=== Running Alembic Migration on RDS PostgreSQL ==='",
        "docker run --rm --env-file /etc/couplelife/backend.env YOUR_AWS_ACCOUNT_ID.dkr.ecr.ap-southeast-1.amazonaws.com/couplelife-backend:latest alembic upgrade head",
        "echo '=== Seeding 3,072 Places into PostgreSQL ==='",
        "docker run --rm --env-file /etc/couplelife/backend.env YOUR_AWS_ACCOUNT_ID.dkr.ecr.ap-southeast-1.amazonaws.com/couplelife-backend:latest python scripts/seed_places.py",
        "echo '=== Starting Backend Gateway Container ==='",
        "docker stop couplelife-backend || true",
        "docker rm couplelife-backend || true",
        "docker run -d --name couplelife-backend --restart always --env-file /etc/couplelife/backend.env -p 8080:8080 YOUR_AWS_ACCOUNT_ID.dkr.ecr.ap-southeast-1.amazonaws.com/couplelife-backend:latest",
        "sleep 5",
        "curl -f http://localhost:8080/api/v1/health && echo BACKEND_HEALTH_OK"
    ]
    return run_ssm(inst, cmds, timeout=300)

if __name__ == "__main__":
    ok_ai, _ = deploy_ai_service()
    if not ok_ai:
        print("FAILED to deploy AI Service")
        sys.exit(1)

    ok_be, _ = deploy_backend()
    if not ok_be:
        print("FAILED to deploy Backend")
        sys.exit(1)

    print("\nALL SERVICES DEPLOYED SUCCESSFULLY!")
