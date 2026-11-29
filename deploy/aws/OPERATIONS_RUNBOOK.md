# AWS Operations Runbook — CoupleLife AI (Couple Assistant)

**Region:** `ap-southeast-1` (Singapore)  
**Target AWS Account:** `YOUR_AWS_ACCOUNT_ID`  
**Purpose:** Day-to-day operations, financial governance, remote maintenance, and troubleshooting.

---

## 1. AWS Billing, Credits & Cost Monitoring

### 1.1 How to Check AWS Credits Balance
AWS promotional credits are tracked separately from cash billing.
1. Sign in to the **AWS Management Console** using your root or IAM admin credentials.
2. In the top navigation search bar, type `Billing and Cost Management` and press **Enter** (or navigate to `https://console.aws.amazon.com/billing/home`).
3. In the left navigation menu under **Billing**, click **Credits**.
4. Review:
   - **Remaining Credit Balance:** Verify your ~$170.00 USD promotional credits are active.
   - **Expiration Date:** Ensure credits cover the 30-day lifecycle (2026-11-26 to 2026-12-26).
   - **Eligible Services:** Confirm EC2, RDS, VPC (NAT Gateway), ALB, CloudFront, S3 are covered.

### 1.2 How to Check Current Bills & Monthly Projections
1. On the **Billing Home** dashboard, observe the **Cost summary** card:
   - **Month-to-date spend:** Current charges accrued this calendar month.
   - **Forecasted month-end spend:** Projected bill if current resource burn continues.
2. In the left menu, select **Bills**:
   - Expand the current billing period to view charges grouped by service (e.g., `Amazon Virtual Private Cloud`, `Amazon Relational Database Service`, `Amazon Elastic Compute Cloud`).
   - Check the **Credits applied** section at the bottom to verify that 100% of eligible charges are offset against promotional credits.

### 1.3 How to Use AWS Cost Explorer
1. In the left navigation menu, click **Cost Explorer**. (If visiting for the first time, click *Enable Cost Explorer*).
2. Set **Granularity** to `Daily`.
3. Set **Dimension** to `Usage Type` or `Service`.
4. Apply Filter:
   - **Tag:** `Project = CoupleLifeAI`.
5. Expected Daily Run Rate:
   - Target burn rate: **$3.80 – $4.15 USD / day** (approx. $123.87/mo).
   - If daily spend spikes above **$6.00 USD / day**, immediately check for unexpected data transfer egress or unattached resources.

### 1.4 How to Inspect AWS Budgets & Alerts
1. In the left menu under **Cost Management**, click **Budgets**.
2. Select `couplelife-ai-30day-budget`.
3. Check status:
   - **Budgeted Amount:** `$130.00 USD`.
   - **Current Spend:** Actual spend vs budget percentage.
   - **Alert Thresholds:**
     * `Alert-Tier-1`: $50 USD (38.5%) -> Early warning.
     * `Alert-Tier-2`: $100 USD (76.9%) -> Mid-month checkpoint.
     * `Alert-Tier-3`: $120 USD (92.3%) -> Near target budget.
     * `Alert-Tier-4`: $140 USD (107.7%) -> Variance threshold ($10 over budget).
     * `Alert-Tier-5`: $150 USD (115.4%) -> Emergency safety stop ($20 remaining before credit limit).

---

## 2. Remote Access via AWS Systems Manager (SSM)

> 🔒 **Zero SSH Notice:** Port 22 is disabled across all security groups. Connecting to EC2 instances does **NOT** require an SSH key, public IP, or bastion host. Access is handled securely via AWS Systems Manager Session Manager.

### 2.1 Connect via AWS Web Console (Browser Terminal)
1. Open the **EC2 Management Console** in `ap-southeast-1` (Singapore).
2. In the left sidebar, click **Instances**.
3. Select the target instance:
   - `couplelife-prod-backend-ec2` (Backend API)
   - `couplelife-prod-ai-service-ec2` (AI Microservice)
4. Click the orange **Connect** button at the top right.
5. In the Connect dialog, select the **Session Manager** tab.
6. Click **Connect**. A terminal session will open directly in your web browser with root/ssm-user privileges.

### 2.2 Common Maintenance Commands via SSM

#### Inspect Running Containers:
```bash
# View active Docker containers
sudo docker ps

# Check container logs in real time
sudo docker logs -f couplelife-backend
sudo docker logs -f couplelife-ai-service
```

#### Check System Resource Utilization:
```bash
# Check memory (RAM) usage
free -h

# Check CPU and active processes
htop  # or top

# Check disk space on EBS volume
df -h /
```

#### Restart Service Container:
```bash
cd /opt/couplelife
sudo docker compose -f docker-compose.prod.yml restart
```

#### Check SSM Agent Status:
```bash
sudo systemctl status amazon-ssm-agent
```

---

## 3. Cost-Optimization Operations (Nightly / Idle Shutdown)

If the demo is not actively being tested outside normal working hours, you can stop the 2 EC2 instances to save compute costs (~$11.00 USD over 30 days).

> ⚠️ **Note:** Stopping EC2 instances does **NOT** release EBS storage charges or NAT Gateway hourly charges, but completely halts EC2 hourly compute billing.

### 3.1 Stopping EC2 Instances
1. Open the **EC2 Console** -> **Instances**.
2. Select both `couplelife-prod-backend-ec2` and `couplelife-prod-ai-service-ec2`.
3. Click **Instance state** -> **Stop instance**.
4. Confirm by clicking **Stop**.

### 3.2 Starting EC2 Instances
1. Select both stopped instances.
2. Click **Instance state** -> **Start instance**.
3. The instances will boot up, automatically start the Docker daemon, mount EBS, and launch containers via systemd / docker restart policy `always`.
4. The private IP remains unchanged within the VPC subnet, and Route 53 DNS records continue resolving properly.

---

## 4. Application Health & Logs Inspection

### 4.1 CloudWatch Logs
1. Open **CloudWatch Console** -> **Log groups**.
2. Navigate to:
   - `/aws/ec2/couplelife-backend`: Application stdout/stderr logs from Backend FastAPI.
   - `/aws/ec2/couplelife-ai-service`: AI Microservice logs (Cloudflare embeddings, Groq completions, TOPSIS ranking).
   - `/aws/rds/instance/couplelife-prod-postgres/postgresql`: Database query and connection logs.

### 4.2 Application Load Balancer Health
1. Open **EC2 Console** -> **Target groups**.
2. Select `tg-couplelife-backend-8080`.
3. In the **Targets** tab:
   - Verify health state: **Healthy** (HTTP 200 returned from `/api/v1/health`).
   - If state is **Unhealthy**: Check container logs on Backend EC2 via SSM Session Manager.

### 4.3 Database Connectivity Check
To verify RDS PostgreSQL from Backend EC2:
```bash
# Connect to Backend EC2 via SSM Session Manager, then run:
nc -zv postgres.couplelife.internal 5432
# Output should show: Connection to postgres.couplelife.internal 5432 port [tcp/postgresql] succeeded!
```

---

## 5. Emergency Incident Response Protocol

| Incident Type | Diagnostic Step | Immediate Action |
| :--- | :--- | :--- |
| **Budget Alert Tier 4 ($140) Fired** | Check Cost Explorer for anomalous egress data transfer or unintended instances. | Execute stop on EC2 instances or review NAT GW traffic. |
| **ALB Returning 502 Bad Gateway** | Target group reports Backend instance `Unhealthy`. | SSM into Backend EC2 -> `sudo docker logs couplelife-backend` -> restart container. |
| **AI Recommendations Failing** | Check Cloudflare Workers AI token or Groq API rate limits. | Verify NAT Gateway egress is active and API keys in Secrets Manager are valid. |
| **Database Connection Refused** | Check RDS instance status in RDS Console. | Verify `sg-rds` allows port 5432 from `sg-ec2-backend`. |
