#!/bin/bash
# ==============================================================================
# EC2 User Data — AI Service Instance
# Operating System: Amazon Linux 2023 / Ubuntu 24.04 LTS (x86_64)
# ==============================================================================
set -euo pipefail

echo "=== [1/6] Update system & install dependencies ==="
dnf update -y || apt-get update -y
dnf install -y docker awscli amazon-ssm-agent jq || apt-get install -y docker.io awscli amazon-ssm-agent jq

echo "=== [2/6] Enable & Start Services ==="
systemctl enable --now amazon-ssm-agent
systemctl enable --now docker
usermod -aG docker ec2-user || usermod -aG docker ubuntu || true

echo "=== [3/6] Configure Docker daemon logging to prevent disk fill ==="
mkdir -p /etc/docker
cat <<EOF > /etc/docker/daemon.json
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "20m",
    "max-file": "5"
  }
}
EOF
systemctl restart docker

echo "=== [4/6] Retrieve Secrets from AWS Secrets Manager ==="
AWS_REGION="ap-southeast-1"
SECRET_NAME="couplelife/production/ai-service"

# Retrieve secret JSON payload
SECRETS_JSON=$(aws secretsmanager get-secret-value --region "$AWS_REGION" --secret-id "$SECRET_NAME" --query SecretString --output text)

mkdir -p /etc/couplelife
cat <<EOF > /etc/couplelife/ai-service.env
PORT=8000
EMBED_PROVIDER=cloudflare
AI_PROVIDER=groq
INTERNAL_API_SECRET=$(echo "$SECRETS_JSON" | jq -r .INTERNAL_API_SECRET)
CLOUDFLARE_ACCOUNT_ID=$(echo "$SECRETS_JSON" | jq -r .CLOUDFLARE_ACCOUNT_ID)
CLOUDFLARE_API_TOKEN=$(echo "$SECRETS_JSON" | jq -r .CLOUDFLARE_API_TOKEN)
GROQ_API_KEY=$(echo "$SECRETS_JSON" | jq -r .GROQ_API_KEY)
GROQ_MODEL=openai/gpt-oss-20b
GROQ_TIMEOUT_SECONDS=30
GROQ_MAX_RETRIES=2
AI_FALLBACK_ENABLED=true
EOF
chmod 600 /etc/couplelife/ai-service.env

echo "=== [5/6] Install Systemd Unit File for Container Persistence ==="
cat <<EOF > /etc/systemd/system/couplelife-ai-service.service
[Unit]
Description=CoupleLife AI Service Container
After=docker.service
Requires=docker.service

[Service]
TimeoutStartSec=0
Restart=always
RestartSec=5s
ExecStartPre=-/usr/bin/docker stop couplelife-ai-service
ExecStartPre=-/usr/bin/docker rm couplelife-ai-service
ExecStart=/usr/bin/docker run --name couplelife-ai-service \
  --env-file /etc/couplelife/ai-service.env \
  -p 8000:8000 \
  \${AI_SERVICE_IMAGE}
ExecStop=/usr/bin/docker stop couplelife-ai-service

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
echo "=== [6/6] AI Service EC2 User Data Execution Completed ==="
