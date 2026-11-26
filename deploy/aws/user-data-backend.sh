#!/bin/bash
# ==============================================================================
# EC2 User Data — Backend Gateway Instance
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
SECRET_NAME="couplelife/production/backend"

# Retrieve secret JSON payload
SECRETS_JSON=$(aws secretsmanager get-secret-value --region "$AWS_REGION" --secret-id "$SECRET_NAME" --query SecretString --output text)

mkdir -p /etc/couplelife
cat <<EOF > /etc/couplelife/backend.env
PORT=8080
ENV=production
SECRET_KEY=$(echo "$SECRETS_JSON" | jq -r .SECRET_KEY)
INTERNAL_TOKEN=$(echo "$SECRETS_JSON" | jq -r .INTERNAL_TOKEN)
DATABASE_URL=$(echo "$SECRETS_JSON" | jq -r .DATABASE_URL)
AI_SERVICE_URL=$(echo "$SECRETS_JSON" | jq -r .AI_SERVICE_URL)
ENABLE_LOCAL_ROUTE_PROXY=true
ENABLE_PRODUCTION_ROUTE_PROXY=true
ENABLE_LOCAL_ROUTE_POI_PROXY=true
ENABLE_LOCAL_MULTI_WAYPOINT_PROXY=true
ENABLE_LOCAL_ITINERARY_REFINE_PROXY=true
CORS_ORIGINS=$(echo "$SECRETS_JSON" | jq -r .CORS_ORIGINS)
EOF
chmod 600 /etc/couplelife/backend.env

echo "=== [5/6] Install Systemd Unit File for Container Persistence ==="
cat <<EOF > /etc/systemd/system/couplelife-backend.service
[Unit]
Description=CoupleLife Backend Gateway Container
After=docker.service
Requires=docker.service

[Service]
TimeoutStartSec=0
Restart=always
RestartSec=5s
ExecStartPre=-/usr/bin/docker stop couplelife-backend
ExecStartPre=-/usr/bin/docker rm couplelife-backend
ExecStart=/usr/bin/docker run --name couplelife-backend \
  --env-file /etc/couplelife/backend.env \
  -p 8080:8080 \
  \${BACKEND_IMAGE}
ExecStop=/usr/bin/docker stop couplelife-backend

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
echo "=== [6/6] Backend EC2 User Data Execution Completed ==="
