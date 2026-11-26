# AWS Teardown Guide — CoupleLife AI (Couple Assistant)

**Region:** `ap-southeast-1` (Singapore) & `us-east-1` (Global CloudFront / WAF)  
**Target Expiration:** 2026-12-26 (30-day lifecycle)  
**Emergency Threshold:** Budget alert Tier 5 ($150 USD) or explicit user cancellation.

---

## 1. Pre-Teardown Local Database Backup

Before destroying cloud resources, capture a final snapshot of the PostgreSQL database to preserve all user accounts, profile changes, and saved itineraries.

### 1.1 Local Dump via SSM Session Port Forwarding
From your local development machine (with AWS CLI and PostgreSQL client tools installed):

```bash
# Step 1: Start SSM Port Forwarding session to RDS via Backend EC2
aws ssm start-session \
  --target <BACKEND_EC2_INSTANCE_ID> \
  --document-name AWS-StartPortForwardingSessionToRemoteHost \
  --parameters '{"host":["postgres.couplelife.internal"],"portNumber":["5432"],"localPortNumber":["15432"]}' \
  --region ap-southeast-1
```

In a second local terminal:
```bash
# Step 2: Run pg_dump through the forwarded local port
pg_dump -h 127.0.0.1 -p 15432 -U couplelife_admin -d couplelife_prod -F c -b -v -f ./couplelife_prod_final_backup.dump

# Enter the RDS master password when prompted (retrieved from Secrets Manager)
```

Alternatively, run pg_dump directly on the Backend EC2 instance via SSM Session Manager:
```bash
# Inside Backend EC2 SSM Session:
pg_dump -h postgres.couplelife.internal -U couplelife_admin -d couplelife_prod -F c -f /tmp/backup.dump
# Base64 encode or copy to S3 before terminating
```

---

## 2. Emergency Kill-Switch Procedure (Instant Cost Halt)

If an unexpected billing alert fires (Tier 4 or Tier 5) and you need to **immediately halt $95%+ of ongoing burn within 3 minutes**:

### Priority 1: Delete NAT Gateway & Release EIP
The NAT Gateway is the single largest fixed hourly cost (~$43.37/mo).
```bash
# Find NAT Gateway ID
NAT_ID=$(aws ec2 describe-nat-gateways --filter "Name=tag:Project,Values=CoupleLifeAI" --query "NatGateways[0].NatGatewayId" --output text --region ap-southeast-1)

# Delete NAT Gateway
aws ec2 delete-nat-gateway --nat-gateway-id $NAT_ID --region ap-southeast-1

# Release associated Elastic IP once NAT Gateway transitions to deleted
```

### Priority 2: Stop or Terminate EC2 Instances
```bash
# Stop all Project EC2 instances immediately
aws ec2 stop-instances --instance-ids \
  $(aws ec2 describe-instances --filters "Name=tag:Project,Values=CoupleLifeAI" "Name=instance-state-name,Values=running" --query "Reservations[].Instances[].InstanceId" --output text --region ap-southeast-1) \
  --region ap-southeast-1
```

### Priority 3: Delete Application Load Balancer
```bash
ALB_ARN=$(aws elbv2 describe-load-balancers --names "couplelife-prod-alb" --query "LoadBalancers[0].LoadBalancerArn" --output text --region ap-southeast-1)
aws elbv2 delete-load-balancer --load-balancer-arn $ALB_ARN --region ap-southeast-1
```

---

## 3. Automated Full Teardown via Terraform

The primary and recommended method for clean, complete decommission is using Terraform Infrastructure as Code.

### Step 1: Navigate to Terraform Directory
```bash
cd deploy/aws/terraform
```

### Step 2: Empty S3 Buckets First
> ⚠️ **Critical Terraform Note:** S3 buckets containing objects or versioned objects will block `terraform destroy` with a `BucketNotEmpty` error. Empty them beforehand:

```bash
# Empty frontend S3 bucket
BUCKET_NAME=$(terraform output -raw s3_bucket_name 2>/dev/null || echo "couplelife-frontend-prod-singapore")
aws s3 rm s3://$BUCKET_NAME --recursive --region ap-southeast-1
```

### Step 3: Run Terraform Destroy
```bash
# Review resources to be destroyed
terraform plan -destroy -out=destroy.tfplan

# Execute destruction
terraform apply destroy.tfplan
```

### Step 4: Verify Clean Exit
Terraform will delete:
- CloudFront distribution (disables first, then waits for deletion)
- WAF v2 Web ACL
- Application Load Balancer, Listeners, and Target Groups
- EC2 instances and EBS volumes
- RDS PostgreSQL instance and Subnet Groups
- NAT Gateway and Elastic IP
- Route 53 Private Hosted Zone
- Security Groups, Subnets, Route Tables, Internet Gateway, VPC
- Secrets Manager secrets and CloudWatch Log Groups

---

## 4. Automated CLI Script Teardown (`teardown.py`)

For situations where Terraform state is unavailable or partial resources remain:

```bash
# Dry run to preview resources marked for deletion
python deploy/aws/scripts/teardown.py --dry-run --region ap-southeast-1

# Execute real teardown with automated confirmation
python deploy/aws/scripts/teardown.py --region ap-southeast-1 --project-tag CoupleLifeAI --force-s3-empty
```

---

## 5. Post-Teardown Verification

After execution, always complete the **18-Point Teardown Checklist** (`deploy/aws/TEARDOWN_CHECKLIST.md`) to guarantee that zero billable resources remain across all regions.
