
# CoupleLife AI

CoupleLife AI là nền tảng gợi ý địa điểm và lập lịch trình hẹn hò dành cho các cặp đôi tại TP. Hồ Chí Minh. Ứng dụng kết hợp dữ liệu địa điểm, tìm kiếm ngữ nghĩa, thuật toán đề xuất và tối ưu tuyến đường để hỗ trợ người dùng xây dựng lịch trình phù hợp với sở thích, thời gian và ngân sách.

Hệ thống được phát triển theo kiến trúc Full-stack và triển khai trên AWS tại Region Singapore (ap-southeast-1).

## Liên kết dự án

| Hạng mục | Đường dẫn |
| :--- | :--- |
| Website | [CoupleLife AI](https://d2e5dd7odfq09h.cloudfront.net/) |
| Video giới thiệu | [YouTube](https://youtu.be/PHCZ3AdHt4U) |
| Mã nguồn | [GitHub Repository](https://github.com/LNTruongg/CoupleLife-AI) |
| Dự toán chi phí | [AWS Pricing Calculator](https://calculator.aws/#/estimate?id=01ec0aee30504f4a008d08d0db765ffb13d06485) |

## Tính năng chính

- **Khám phá địa điểm:** Tìm kiếm quán ăn, quán cà phê và các địa điểm vui chơi theo nhu cầu người dùng.
- **Đề xuất thông minh:** Kết hợp tìm kiếm ngữ nghĩa và các tiêu chí như sở thích, khoảng cách, chi phí để xếp hạng địa điểm.
- **Tìm kiếm theo tuyến đường:** Khám phá các địa điểm nằm dọc đường đi giữa điểm xuất phát và điểm đến.
- **Lập lịch trình hẹn hò:** Lựa chọn, thêm, xóa và sắp xếp các điểm dừng trên bản đồ.
- **Tối ưu lịch trình:** Tính toán khoảng cách, thời gian di chuyển, ngân sách và các ràng buộc về giờ hoạt động.
- **Trợ lý AI:** Hỗ trợ đề xuất địa điểm và điều chỉnh lịch trình theo nhu cầu người dùng.
- **Tarot tích hợp AI:** Giải thích ý nghĩa các lá bài Tarot và đưa ra những góc nhìn tham khảo về tình yêu, các mối quan hệ và cuộc sống.
- **Quản lý tài khoản:** Đăng ký, đăng nhập, lưu lịch trình và khôi phục mật khẩu bằng email OTP.

## Công nghệ sử dụng

| Thành phần | Công nghệ |
| :--- | :--- |
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| UI & Animation | Lucide Icons, Framer Motion, GSAP |
| Backend | Python, FastAPI, RESTful API |
| AI Service | Python, FastAPI, Hybrid Recommendation |
| Large Language Model | Groq API — GPT-OSS-20B |
| Embedding Model | BGE-M3 — Cloudflare Workers AI |
| Semantic Search | Vector Search, Semantic Similarity |
| Recommendation Engine | Hybrid Ranking, Multi-Criteria Recommendation |
| Route Planning | OSRM (Open Source Routing Machine) |
| Route Optimization | 2-opt Algorithm |
| Geospatial Data | OpenStreetMap (OSM) |
| Interactive Map | Leaflet |
| Database | PostgreSQL |
| Database Migration | Alembic |
| Authentication | JWT, Session Management |
| Email & OTP | Gmail SMTP |
| Automated Testing | Pytest |
| Containerization | Docker |
| Container Registry | Amazon ECR |
| CI/CD | GitHub Actions |
| Deployment Strategy | Rolling Deployment, Rollback |
| Cloud Authentication | AWS IAM, OpenID Connect (OIDC) |
| Secrets Management | AWS Secrets Manager |
| Application Security | AWS WAF, Security Groups |
| Monitoring | Amazon CloudWatch, Amazon SNS |
| Cloud Infrastructure | Amazon Web Services (AWS) |
| Version Control | Git, GitHub |

## Kiến trúc hệ thống

Ứng dụng gồm ba thành phần chính: Frontend, Backend và AI Service.

```text
Frontend (React + TypeScript)
            |
            | REST API
            v
Backend (FastAPI)
     |            |
     |            +---- PostgreSQL
     |
     v
AI Service (FastAPI)
     |
     +---- Groq API
     +---- Cloudflare Workers AI
     +---- OSRM
```

- **Frontend:** Xử lý giao diện, bản đồ, tìm kiếm địa điểm và tương tác với người dùng.
- **Backend:** Quản lý tài khoản, xác thực, dữ liệu địa điểm, lịch trình và kết nối cơ sở dữ liệu.
- **AI Service:** Xử lý tìm kiếm ngữ nghĩa, xếp hạng địa điểm, tối ưu lịch trình và tích hợp các dịch vụ AI.

## Kiến trúc triển khai AWS

Hệ thống được triển khai trên hai Availability Zones nhằm nâng cao tính sẵn sàng và hạn chế gián đoạn khi một máy chủ gặp sự cố.

```text
                         Users
                           |
                         HTTPS
                           |
                  CloudFront + WAF
                      /         \
                     /           \
              Private S3         ALB
              (Frontend)      /       \
                             /         \
                   Private EC2 A    Private EC2 B
                   +-----------+    +-----------+
                   | Backend   |    | Backend   |
                   | AI Service|    | AI Service|
                   +-----------+    +-----------+
                             \         /
                              \       /
                           RDS PostgreSQL
                               Multi-AZ
```

### Các dịch vụ AWS

| Dịch vụ | Vai trò |
| :--- | :--- |
| Amazon VPC | Tổ chức mạng riêng với 6 subnet trên 2 Availability Zones |
| Internet Gateway | Kết nối các tài nguyên public với Internet |
| NAT Gateway | Cho phép các EC2 trong private subnet truy cập dịch vụ bên ngoài |
| Amazon EC2 | Chạy Backend và AI Service bằng Docker |
| Auto Scaling Group | Duy trì số lượng EC2 phục vụ ứng dụng |
| Application Load Balancer | Phân phối lưu lượng và kiểm tra trạng thái máy chủ |
| Amazon RDS | Lưu trữ dữ liệu PostgreSQL với cấu hình Multi-AZ |
| Amazon S3 | Lưu trữ các tệp Frontend |
| Amazon CloudFront | Phân phối nội dung và cung cấp truy cập HTTPS |
| AWS WAF | Bảo vệ ứng dụng trước các yêu cầu truy cập bất thường |
| Amazon ECR | Lưu trữ Docker images |
| AWS IAM | Quản lý quyền truy cập và xác thực GitHub Actions bằng OIDC |
| AWS Secrets Manager | Quản lý thông tin cấu hình nhạy cảm |
| AWS Systems Manager | Quản lý và triển khai ứng dụng trên EC2 |
| Amazon CloudWatch | Theo dõi tài nguyên và trạng thái hệ thống |
| Amazon SNS | Hỗ trợ gửi thông báo cảnh báo |
| AWS CloudTrail | Theo dõi hoạt động API trên AWS |
| AWS Budgets | Theo dõi chi phí và thiết lập cảnh báo ngân sách |

### Thiết kế mạng

- 1 VPC với CIDR 10.0.0.0/16.
- 2 Availability Zones tại Region Singapore.
- 2 Public Subnets dành cho ALB và NAT Gateway.
- 2 Private Application Subnets dành cho EC2.
- 2 Private Database Subnets dành cho RDS.
- 2 NAT Gateway, mỗi Availability Zone sử dụng một NAT Gateway.
- S3 Gateway Endpoint hỗ trợ truy cập Amazon S3 từ private subnet.
- Security Groups kiểm soát lưu lượng giữa các thành phần.

### Triển khai ứng dụng

Mỗi EC2 chạy hai Docker containers:

| Container | Port |
| :--- | :--- |
| Backend | 8080 |
| AI Service | 8000 |

Application Load Balancer chuyển tiếp các yêu cầu API đến Backend. Backend giao tiếp với AI Service thông qua mạng Docker nội bộ và kết nối đến Amazon RDS PostgreSQL.

Frontend được build thành các tệp tĩnh, lưu trữ trên private S3 bucket và phân phối thông qua CloudFront bằng Origin Access Control (OAC).

## CI/CD

Quy trình kiểm thử và triển khai được tự động hóa bằng GitHub Actions.

```text
GitHub Repository
        |
        v
GitHub Actions
        |
        +---- Automated Testing
        +---- Frontend Build
        +---- Docker Build
        |
        v
AWS IAM OIDC Authentication
        |
        +---- Push Docker Images to ECR
        +---- Deploy Frontend to S3
        +---- CloudFront Invalidation
        +---- Database Migration
        +---- Rolling Deployment via SSM
        +---- Health Check
```

Quy trình sử dụng IAM OIDC để xác thực với AWS mà không cần lưu AWS Access Key dài hạn trong GitHub.

Backend và AI Service được cập nhật lần lượt trên các EC2. Hệ thống kiểm tra trạng thái ứng dụng sau khi triển khai và hỗ trợ rollback khi phiên bản mới gặp lỗi.

## Cấu trúc mã nguồn

```text
CoupleLife-AI/
├── frontend/           # Giao diện người dùng
├── backend/            # Backend API và xử lý nghiệp vụ
├── ai-service/         # AI Recommendation Service
├── deploy/             # Cấu hình và tài liệu triển khai
├── scripts/            # Các script hỗ trợ
├── .github/workflows/  # GitHub Actions workflows
└── README.md
```

## Cài đặt môi trường local

### Yêu cầu

- Node.js và npm
- Python 3.10+
- PostgreSQL
- Docker
- Git

### Clone repository

```bash
git clone https://github.com/LNTruongg/CoupleLife-AI.git
cd CoupleLife-AI
```

Repository yêu cầu quyền truy cập GitHub.

### Khởi chạy Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend mặc định sử dụng địa chỉ:

```text
http://localhost:5173
```

### Khởi chạy AI Service

```bash
cd ai-service
python -m venv .venv
```

Kích hoạt môi trường ảo trên Windows PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1
```

Hoặc trên Linux/macOS:

```bash
source .venv/bin/activate
```

Cài đặt các thư viện cần thiết:

```bash
pip install -r requirements.txt
```

Cấu hình các biến môi trường cho AI Service trước khi khởi chạy.

```bash
python -m uvicorn server:app --host 127.0.0.1 --port 8000 --reload
```

### Cấu hình Backend

Backend yêu cầu kết nối PostgreSQL và cấu hình giao tiếp với AI Service.

Trước khi khởi chạy, cần thiết lập các biến môi trường, kết nối cơ sở dữ liệu và thực hiện migration theo cấu hình trong thư mục backend.

### Cổng dịch vụ mặc định

| Dịch vụ | Địa chỉ |
| :--- | :--- |
| Frontend | http://localhost:5173 |
| Backend | http://localhost:8080 |
| AI Service | http://127.0.0.1:8000 |
| PostgreSQL | localhost:5432 |

## Bảo mật

- Không lưu API keys, mật khẩu hoặc thông tin kết nối cơ sở dữ liệu trực tiếp trong mã nguồn.
- Sử dụng biến môi trường khi phát triển local và AWS Secrets Manager khi triển khai production.
- Backend và AI Service được triển khai trong private subnets.
- S3 bucket không cho phép truy cập công khai trực tiếp.
- Sử dụng CloudFront, AWS WAF và Security Groups để kiểm soát truy cập.
- Sử dụng IAM OIDC cho quy trình CI/CD.

## Chi phí vận hành AWS

Chi phí được ước tính bằng AWS Pricing Calculator dựa trên cấu hình triển khai hiện tại.

| Hạng mục | Chi phí dự kiến |
| :--- | ---: |
| VPC, NAT Gateway và Public IPv4 | $101.32/tháng |
| Amazon RDS | $46.40/tháng |
| Amazon EC2 và EBS | $42.38/tháng |
| Application Load Balancer | $24.24/tháng |
| AWS WAF | $7.60/tháng |
| Các dịch vụ khác | $3.83/tháng |
| **Tổng chi phí hàng tháng** | **$223.77** |
| **Chi phí dự kiến trong 14 ngày** | **Khoảng $103** |

Chi phí thực tế phụ thuộc vào thời gian vận hành, lưu lượng truy cập và mức sử dụng tài nguyên.

[Chi tiết dự toán trên AWS Pricing Calculator](https://calculator.aws/#/estimate?id=01ec0aee30504f4a008d08d0db765ffb13d06485)

## Định hướng phát triển

- Lập lịch trình và chia sẻ kế hoạch giữa hai người.
- Tích hợp thông báo nhắc lịch hẹn.
- Điều chỉnh lịch trình dựa trên thời tiết và giao thông.
- Mở rộng dữ liệu địa điểm sang các thành phố khác.
- Nâng cao chất lượng đề xuất và thuật toán tối ưu lịch trình.
- Nghiên cứu tích hợp Amazon Bedrock.
- Sử dụng Amazon Route 53 và AWS Certificate Manager cho tên miền riêng.
- Nghiên cứu Amazon SQS, ElastiCache và ECS Fargate.
- Nâng cao khả năng bảo mật và tối ưu chi phí vận hành.

## Authors

CoupleLife AI is designed and developed by:

| Full Name | Email |
| :--- | :--- |
| Trần Thành Phú | thanhphutv0@gmail.com |
| Lê Nhật Trường | lenhattruongbt71@gmail.com |
| Hoàng Trọng Đàn | [email] |
| Dương Ngọc Hân | dngochan89@gmail.com |
| Võ Kim Đắc | vokindac@gmail.com |

## Copyright

Copyright © 2026 CoupleLife AI.

Copyright belongs to the authors listed above.
All rights reserved.

All rights reserved.
