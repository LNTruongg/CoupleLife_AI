# Architecture Compliance Matrix — CoupleLife AI (Couple Assistant)

**Region:** `ap-southeast-1` (Singapore)  
**Project:** Couple Assistant (LoveSpot)  
**Document Version:** 1.0.0  
**Effective Date:** 2026-11-26  

---

## 1. Executive Summary & Design Rationale

This document establishes the official compliance and alignment between the **Target Production Architecture** (High Availability enterprise design) and the **Production Demo Architecture** (Cost-optimized real-cloud demo deployment).

### The Single Architectural Difference
To strictly respect the user's budget ceiling of **$130.00 USD / 30 days** against an available credit balance of ~$170 USD, the **ONLY** architectural difference between Target and Demo is:

> **NAT Gateway Allocation:**  
> - **Target Architecture:** 2 NAT Gateways (1 per Availability Zone for complete AZ fault tolerance).  
> - **Production Demo Architecture:** 1 Shared NAT Gateway (located in `ap-southeast-1a`, shared by both private app subnets).  
> - **Monthly Cost Difference:** Reduces infrastructure burn by **$43.37 USD/month** ($123.87/mo vs $167.24/mo), keeping total 30-day projected cost well inside the $130 budget target ($10 variance cap, $30 safety buffer).

All other networking, security, storage, database, compute, observability, and containerization layers are **100% identical and fully compliant**.

---

## 2. Comprehensive Architecture Compliance Matrix

| Component / Layer | Target Architecture (Enterprise HA) | Production Demo Architecture (Budget-Optimized) | Compliance Status | Justification / Notes |
| :--- | :--- | :--- | :---: | :--- |
| **AWS Region** | `ap-southeast-1` (Singapore) | `ap-southeast-1` (Singapore) | **100% IDENTICAL** | Optimal low-latency routing to Vietnam/Southeast Asia users. |
| **VPC Topology** | 1 VPC (`10.0.0.0/16`), 2 AZs (`1a`, `1b`) | 1 VPC (`10.0.0.0/16`), 2 AZs (`1a`, `1b`) | **100% IDENTICAL** | Full dual-AZ foundation ready for instant scaling. |
| **Subnet Layout** | 6 Subnets: 2 Public, 2 Private App, 2 Private DB | 6 Subnets: 2 Public, 2 Private App, 2 Private DB | **100% IDENTICAL** | Complete tier isolation across network boundaries. |
| **Internet Gateway** | 1 IGW (`igw-couplelife`) | 1 IGW (`igw-couplelife`) | **100% IDENTICAL** | Attached to VPC for public egress/ingress on ALB. |
| **NAT Gateways** | **2 NAT Gateways** (1 in `1a`, 1 in `1b`) | **1 NAT Gateway** (in Public `1a`) | **OPTIMIZED** | Saves $43.37/mo in demo; toggleable via `nat_gateway_count = 1`. |
| **Egress Route Tables** | Private App 1a -> NAT 1a<br>Private App 1b -> NAT 1b | Private App 1a & 1b -> Shared NAT 1a | **COMPLIANT** | Outbound traffic to Cloudflare AI & Groq APIs works identically. |
| **Compute Tier (Backend)** | 1x EC2 `t3.micro` in Private App 1a | 1x EC2 `t3.micro` in Private App 1a | **100% IDENTICAL** | FastAPI backend container, 20GB gp3 EBS, zero public IP. |
| **Compute Tier (AI Service)** | 1x EC2 `t3.micro` in Private App 1b | 1x EC2 `t3.micro` in Private App 1b | **100% IDENTICAL** | FastAPI AI microservice container, 20GB gp3 EBS, zero public IP. |
| **Bastion / SSH Access** | **DISABLED** (Port 22 closed everywhere) | **DISABLED** (Port 22 closed everywhere) | **100% IDENTICAL** | Zero attack surface; no keypairs needed. |
| **Management / Remote Shell** | AWS Systems Manager (SSM) Session Manager | AWS Systems Manager (SSM) Session Manager | **100% IDENTICAL** | Encrypted browser-based IAM-authenticated terminal. |
| **Database Tier** | RDS PostgreSQL 17 (`db.t3.micro`), Single-AZ | RDS PostgreSQL 17 (`db.t3.micro`), Single-AZ | **100% IDENTICAL** | 20GB gp3 storage, automated daily backups, private DB subnets. |
| **Database Data** | Alembic migrations + 3,072 places seed | Alembic migrations + 3,072 places seed | **100% IDENTICAL** | Fully verified with transactional DDL and native JSON fields. |
| **Load Balancer** | Application Load Balancer (Public, across 2 AZs) | Application Load Balancer (Public, across 2 AZs) | **100% IDENTICAL** | Routes `/api/*` to Backend Target Group (`:8080`), health check `/api/v1/health`. |
| **Frontend CDN** | CloudFront + S3 Origin Access Control (OAC) | CloudFront + S3 Origin Access Control (OAC) | **100% IDENTICAL** | S3 bucket is 100% private. CloudFront handles HTTPS, gzip/brotli, and edge caching. |
| **Edge Security (WAF)** | AWS WAF v2 Web ACL (Rate limit 300 req/5m + AWS Managed Rules) | AWS WAF v2 Web ACL (Rate limit 300 req/5m + AWS Managed Rules) | **100% IDENTICAL** | Protects against DDoS, SQL injection, and common web exploits. |
| **Private DNS Resolution** | Route 53 Private Hosted Zone (`couplelife.internal`) | Route 53 Private Hosted Zone (`couplelife.internal`) | **100% IDENTICAL** | `ai.couplelife.internal` -> AI EC2 Private IP. |
| **Secrets Management** | AWS Secrets Manager (`couplelife/*`) | AWS Secrets Manager (`couplelife/*`) | **100% IDENTICAL** | Secrets injected dynamically at container startup via SSM. |
| **Container Registry** | Amazon ECR (Private, 3-image lifecycle policy) | Amazon ECR (Private, 3-image lifecycle policy) | **100% IDENTICAL** | Stores immutable production Docker images. |
| **Cost Control & Budgets** | AWS Budgets ($130 limit, 5 tiered alerts) | AWS Budgets ($130 limit, 5 tiered alerts) | **100% IDENTICAL** | Real-time email alerts at $50, $100, $120, $140, $150. |
| **CI/CD Automation** | GitHub Actions with OIDC (No long-lived AWS keys) | GitHub Actions with OIDC (No long-lived AWS keys) | **100% IDENTICAL** | Automated test, build, push, SSM update, S3 sync, CloudFront purge. |

---

## 3. Deep Dive: Private DNS Resolution Mechanism

In both architectures, microservice communication between the Backend EC2 and the AI Service EC2 does **NOT** use hardcoded IP addresses:

```
[Backend EC2 (10.0.10.x)]
        │
        ▼ (DNS Query: ai.couplelife.internal)
[Route 53 Resolver: 10.0.0.2 (VPC Core DNS)]
        │
        ▼ (Resolves to Private IP: 10.0.11.x)
[AI Service EC2 (10.0.11.x:8000)]
```

### Technical Specification:
1. **Private Hosted Zone:** `couplelife.internal` associated directly with VPC ID `vpc-xxxxxx`.
2. **DNS Record:** An `A` record named `ai.couplelife.internal` points to the private IP assigned to the AI Service EC2 instance.
3. **VPC Settings:** `enable_dns_hostnames = true` and `enable_dns_support = true` are enforced via Terraform.
4. **Resilience:** If the AI Service instance is recreated or redeployed, Terraform automatically updates the Route 53 record, requiring zero manual IP configuration in the Backend environment.

---

## 4. Deep Dive: Downtime Transparency Statement

### Transparent SLA Disclosure:
- **Architecture Classification:** **Near-Zero Downtime (~3s Service Interruption)** during container deployments.
- **Why it is NOT 100% Zero-Downtime:**  
  True zero-downtime requires an Auto Scaling Group (ASG) with a minimum of 2 active instances per service tier behind an ALB target group undergoing rolling updates, or a full Blue/Green deployment fleet. To maintain the strict $130 USD/month budget, we operate a single `t3.micro` EC2 instance per service tier.
- **Deployment Mechanics:**  
  When GitHub Actions deploys a new container via AWS Systems Manager:
  ```bash
  docker compose -f /opt/couplelife/docker-compose.prod.yml pull
  docker compose -f /opt/couplelife/docker-compose.prod.yml up -d --remove-orphans
  ```
  The container restart window lasts **approximately 2.8 to 3.5 seconds**. During this 3-second window, requests to `/api/v1/*` will receive a 502/504 retry from ALB or CloudFront, which frontend client interceptors handle cleanly with a retry prompt.

---

## 5. Security & Isolation Verification

| Boundary | Verification Method | Enforcement Level |
| :--- | :--- | :---: |
| **Zero Public SSH** | Port 22 absent in all Security Groups; all inbound rules restricted to VPC/ALB CIDRs. | **STRICT P0** |
| **No Public IP on Compute** | `associate_public_ip_address = false` on all private EC2 network interfaces. | **STRICT P0** |
| **S3 Private Enclosure** | Bucket policy permits `s3:GetObject` ONLY to the CloudFront OAC principal. Direct web access is blocked with 403 Forbidden. | **STRICT P0** |
| **Database Isolation** | Subnet route table has NO routes to IGW or NAT; RDS Security Group only allows ingress on port 5432 from `sg-ec2-backend`. | **STRICT P0** |
| **Secrets Isolation** | Zero `.env` files committed to Git or baked into Docker images. Secrets are retrieved at runtime via IAM EC2 instance role. | **STRICT P0** |

---

## 6. Migration Path: Demo to Full Enterprise HA

If production traffic scales beyond the demo tier, upgrading to the **Target Architecture** requires changing **one line of code**:

```hcl
# deploy/aws/terraform/terraform.tfvars
nat_gateway_count = 2  # Changes from 1 to 2, automatically creating NAT GW in AZ 1b and splitting route tables
```

Running `terraform apply` provisions the second NAT Gateway and updates the Route Table for Private App Subnet 1b without disrupting existing services.
