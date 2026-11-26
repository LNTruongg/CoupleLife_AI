# AWS Architecture Specification — Couple Assistant (CoupleLife AI)

**Region:** `ap-southeast-1` (Singapore)  
**Target Environment:** Production 2-Tier EC2 Architecture

---

## 1. Network Topology (VPC & Subnets)

```
VPC: 10.0.0.0/16 (CoupleLife-VPC)
├── Availability Zone: ap-southeast-1a
│   ├── Public Subnet 1a:  10.0.1.0/24   [ALB Node A, NAT Gateway]
│   ├── Private App 1a:    10.0.10.0/24  [EC2 Backend FastAPI]
│   └── Private DB 1a:     10.0.20.0/24  [RDS PostgreSQL Primary]
│
└── Availability Zone: ap-southeast-1b
    ├── Public Subnet 1b:  10.0.2.0/24   [ALB Node B]
    ├── Private App 1b:    10.0.11.0/24  [EC2 AI Service FastAPI]
    └── Private DB 1b:     10.0.21.0/24  [RDS PostgreSQL Subnet Group]
```

### Route Tables:
1. **Public Route Table (`rtb-public`):**
   - `10.0.0.0/16` -> Local
   - `0.0.0.0/0` -> Internet Gateway (`igw-couplelife`)
   - Associated with: `Public Subnet 1a`, `Public Subnet 1b`
2. **Private App Route Table (`rtb-private-app`):**
   - `10.0.0.0/16` -> Local
   - `0.0.0.0/0` -> NAT Gateway (`nat-couplelife` in Public 1a)
   - Associated with: `Private App 1a`, `Private App 1b`
3. **Private DB Route Table (`rtb-private-db`):**
   - `10.0.0.0/16` -> Local
   - Isolated from Internet (No outbound route)
   - Associated with: `Private DB 1a`, `Private DB 1b`

---

## 2. Security Group Matrix (Strict Least Privilege)

| Security Group | Inbound Rules | Outbound Rules | Mục đích |
| :--- | :--- | :--- | :--- |
| **`sg-alb`** (ALB) | `HTTPS (443)` from `0.0.0.0/0`<br>`HTTP (80)` from `0.0.0.0/0` (Redirect HTTPS) | Port `8080` to `sg-ec2-backend` | Tiếp nhận traffic từ Internet / CloudFront |
| **`sg-ec2-backend`** (Backend EC2) | Port `8080` from `sg-alb` | Port `5432` to `sg-rds`<br>Port `8000` to `sg-ec2-ai`<br>`HTTPS (443)` to `0.0.0.0/0` (NAT GW) | Backend API Container |
| **`sg-ec2-ai`** (AI Service EC2) | Port `8000` from `sg-ec2-backend` | `HTTPS (443)` to `0.0.0.0/0` (NAT GW cho Cloudflare & Groq APIs) | Microservice AI Engine |
| **`sg-rds`** (RDS PostgreSQL) | Port `5432` from `sg-ec2-backend` | None | PostgreSQL Database |

> **Bảo mật tuyệt đối:**
> - KHÔNG mở cổng SSH (22) ra Internet trên bất kỳ Security Group nào.
> - Cả 2 EC2 không có Public IP (`associate_public_ip_address = false`).
> - Quản trị và kiểm tra hệ thống thực hiện 100% qua **AWS Systems Manager (SSM) Session Manager**.

---

## 3. Communication & Service Routing

1. **Frontend Hosting:**
   - Static SPA assets (HTML/CSS/JS/Images) lưu trữ tại S3 Bucket riêng tư (`couplelife-frontend-prod-singapore`).
   - Phân phối toàn cầu qua **CloudFront CDN** sử dụng **Origin Access Control (OAC)**. S3 chặn mọi truy cập public trực tiếp.
   - CloudFront Routing:
     - Default behavior (`/*`) -> S3 Bucket Origin.
     - `/api/*` -> ALB Origin (Custom header `X-Origin-Verify` để đảm bảo traffic chỉ đến từ CloudFront).
2. **Backend -> AI Service:**
   - Backend gọi AI Service qua mạng nội bộ VPC bằng Private IP hoặc Route 53 Private Hosted Zone: `http://ai.couplelife.internal:8000`.
   - Mọi request được gắn header `X-Internal-Token` lấy từ AWS Secrets Manager.
3. **Backend -> RDS PostgreSQL:**
   - Kết nối qua endpoint `postgres.couplelife.internal:5432` hoặc RDS endpoint.
4. **Outbound Internet:**
   - Cả 2 EC2 đi Internet qua **NAT Gateway** để gọi Cloudflare Workers AI (`@cf/baai/bge-m3`), Groq API (`openai/gpt-oss-20b`) và OSRM demo router.
