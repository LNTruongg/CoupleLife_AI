import subprocess
import sys
import os

print("=== [1/4] Syncing fresh frontend/dist to S3 ===")
res_s3 = subprocess.run([
    "aws", "s3", "sync",
    r"D:\Project vibe code\PROJECT\LoveSpot_final\couple-assistant-main\frontend\dist",
    "s3://couplelifeai-frontend-2ded3422",
    "--delete"
], capture_output=True, text=True)
print(res_s3.stdout[:300])

print("=== [2/4] Building Backend Docker Image ===")
res_be_build = subprocess.run([
    "docker", "build", "-t", "couple-assistant-main-backend:latest",
    r"D:\Project vibe code\PROJECT\LoveSpot_final\couple-assistant-main\backend"
], capture_output=True, text=True)
if res_be_build.returncode != 0:
    print("Backend build failed:", res_be_build.stderr)
    sys.exit(1)
print("Backend built successfully!")

print("=== [3/4] Building Frontend Docker Image ===")
res_fe_build = subprocess.run([
    "docker", "build", "-t", "couple-assistant-main-frontend:latest",
    r"D:\Project vibe code\PROJECT\LoveSpot_final\couple-assistant-main\frontend"
], capture_output=True, text=True)
if res_fe_build.returncode != 0:
    print("Frontend build failed:", res_fe_build.stderr)
    sys.exit(1)
print("Frontend built successfully!")

print("=== [4/4] Pushing Docker Images to AWS ECR ===")
subprocess.run([
    "docker", "tag", "couple-assistant-main-backend:latest",
    "YOUR_AWS_ACCOUNT_ID.dkr.ecr.ap-southeast-1.amazonaws.com/couplelife-backend:latest"
], check=True)
subprocess.run([
    "docker", "tag", "couple-assistant-main-frontend:latest",
    "YOUR_AWS_ACCOUNT_ID.dkr.ecr.ap-southeast-1.amazonaws.com/couplelife-frontend:latest"
], check=True)

print("Pushing backend to ECR...")
subprocess.run([
    "docker", "push", "YOUR_AWS_ACCOUNT_ID.dkr.ecr.ap-southeast-1.amazonaws.com/couplelife-backend:latest"
], check=True)

print("Pushing frontend to ECR...")
subprocess.run([
    "docker", "push", "YOUR_AWS_ACCOUNT_ID.dkr.ecr.ap-southeast-1.amazonaws.com/couplelife-frontend:latest"
], check=True)

print("=== BUILD AND PUSH COMPLETE! ===")
