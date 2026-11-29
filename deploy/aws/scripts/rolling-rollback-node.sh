#!/usr/bin/env bash
set -euo pipefail

PREV_TAG="${1:-f4ab56c}"
AWS_ACCOUNT_ID="${AWS_ACCOUNT_ID:-$(aws sts get-caller-identity --query Account --output text 2>/dev/null || echo "YOUR_AWS_ACCOUNT_ID")}"
ECR_REGISTRY="${ECR_REGISTRY:-${AWS_ACCOUNT_ID}.dkr.ecr.ap-southeast-1.amazonaws.com}"

echo "=== Rolling Back Node to Stable Tag: $PREV_TAG ==="

python3 - <<EOF
import re

tag = "$PREV_TAG"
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
        print(f"Rolled back {s_path} -> {img_name}:{tag}")
    except Exception as e:
        print(f"Error rolling back {s_path}: {e}")
EOF

systemctl daemon-reload
docker pull "$ECR_REGISTRY/couplelife-ai-service:$PREV_TAG" || true
docker pull "$ECR_REGISTRY/couplelife-backend:$PREV_TAG" || true
systemctl restart couplelife-ai-service
systemctl restart couplelife-backend

echo "=== Node Rollback Completed ==="
