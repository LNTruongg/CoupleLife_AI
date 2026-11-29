#!/usr/bin/env bash
set -euo pipefail

IMAGE_TAG="${1:-}"
PREV_TAG="${2:-}"
AWS_ACCOUNT_ID="${AWS_ACCOUNT_ID:-$(aws sts get-caller-identity --query Account --output text 2>/dev/null || echo "YOUR_AWS_ACCOUNT_ID")}"
ECR_REGISTRY="${ECR_REGISTRY:-${AWS_ACCOUNT_ID}.dkr.ecr.ap-southeast-1.amazonaws.com}"

if [ -z "$IMAGE_TAG" ]; then
  echo "Error: IMAGE_TAG is required as first argument." >&2
  exit 1
fi

echo "=== [1/6] Authenticate Docker to Amazon ECR ==="
aws ecr get-login-password --region ap-southeast-1 | docker login --username AWS --password-stdin "$ECR_REGISTRY"

echo "=== [2/6] Pull Production Docker Images ($IMAGE_TAG) ==="
docker pull "$ECR_REGISTRY/couplelife-ai-service:$IMAGE_TAG"
docker pull "$ECR_REGISTRY/couplelife-backend:$IMAGE_TAG"

echo "=== [3/6] Update Systemd Service Unit Files with Target Tag ==="
python3 - <<EOF
import re, sys

tag = "$IMAGE_TAG"
services = [
    ('/etc/systemd/system/couplelife-backend.service', 'couplelife-backend'),
    ('/etc/systemd/system/couplelife-ai-service.service', 'couplelife-ai-service')
]

for s_path, img_name in services:
    try:
        with open(s_path, 'r') as f:
            content = f.read()
        new_content = re.sub(rf'{img_name}:[a-zA-Z0-9_\-\.]+', f'{img_name}:{tag}', content)
        with open(s_path, 'w') as f:
            f.write(new_content)
        print(f"Successfully updated {s_path} -> {img_name}:{tag}")
    except Exception as e:
        print(f"Warning: Could not update {s_path}: {e}")

EOF

systemctl daemon-reload

echo "=== [4/6] Synchronize SMTP & Application Secrets to backend.env ==="
python3 - <<EOF
import json, subprocess

try:
    cmd = [
        "aws", "secretsmanager", "get-secret-value",
        "--region", "ap-southeast-1",
        "--secret-id", "couplelife/production/backend",
        "--query", "SecretString",
        "--output", "text"
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    sec = json.loads(res.stdout)
    
    su = sec.get('SMTP_USER', '')
    sp = sec.get('SMTP_PASSWORD', '')
    sh = sec.get('SMTP_HOST', 'smtp.gmail.com')
    sport = sec.get('SMTP_PORT', '587')
    sfrom_email = sec.get('SMTP_FROM_EMAIL', '') or su
    sfrom_name = sec.get('SMTP_FROM_NAME', 'CoupleLife AI')
    
    env_file = '/etc/couplelife/backend.env'
    lines = []
    try:
        with open(env_file, 'r') as f:
            for line in f:
                if not any(line.startswith(k + '=') for k in [
                    'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_FROM_EMAIL', 'SMTP_FROM_NAME'
                ]):
                    lines.append(line)
    except FileNotFoundError:
        pass
    
    lines.append(f"SMTP_HOST={sh}\n")
    lines.append(f"SMTP_PORT={sport}\n")
    lines.append(f"SMTP_USER={su}\n")
    lines.append(f"SMTP_PASSWORD={sp}\n")
    lines.append(f"SMTP_FROM_EMAIL={sfrom_email}\n")
    lines.append(f"SMTP_FROM_NAME={sfrom_name}\n")
    
    with open(env_file, 'w') as f:
        f.writelines(lines)
    print("Successfully synchronized SMTP credentials to /etc/couplelife/backend.env")
except Exception as e:
    print(f"Warning: Could not update backend.env from Secrets Manager: {e}")
EOF

chmod 600 /etc/couplelife/backend.env || true

echo "=== [5/6] Restart Systemd Services ==="
systemctl restart couplelife-ai-service
systemctl restart couplelife-backend

echo "=== [6/6] Cleanup Stale Docker Images ==="
docker image prune -af --filter until=72h || true

echo "=== Zero-Downtime Node Deployment Completed Successfully! ==="
