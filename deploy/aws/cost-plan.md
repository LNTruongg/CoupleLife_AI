# KẾ HOẠCH DỰ TOÁN CHI PHÍ & VÒNG ĐỜI 30 NGÀY AWS (SINGAPORE)

**Dự án:** Couple Assistant (CoupleLife AI)  
**Region:** `ap-southeast-1` (Singapore)  
**Thời gian vận hành demo:** Tối đa **30 ngày** (từ ngày tạo tài nguyên)  
**Hạn mức Credits hiện có:** **~170 USD**

---

## 1. MỤC TIÊU NGÂN SÁCH & HẠN MỨC DỰ PHÒNG

| Chỉ số tài chính | Giá trị quy định | Diễn giải & Mục đích |
| :--- | :---: | :--- |
| **Hạn mức Credits khả dụng** | **~170 USD** | Nguồn chi trả chính từ AWS promotional credits |
| **Ngân sách mục tiêu 30 ngày** | **130 USD** | Hạn mức chi tiêu tối đa cho toàn bộ hạ tầng demo |
| **Biên độ phát sinh cho phép** | **+10 USD** | Tối đa chi phí có thể chạm mốc $140 USD do biến động mạng |
| **Quỹ dự phòng an toàn (Buffer)** | **30 USD** | Giữ lại tối thiểu $30 USD để không bao giờ bị trừ vào thẻ cá nhân |
| **Ngưỡng Emergency Teardown** | **150 USD** | Ngưỡng đề xuất kích hoạt hủy hạ tầng khẩn cấp |

---

## 2. SO SÁNH KIẾN TRÚC: PRODUCTION DEMO (1 NAT) VS TARGET ARCHITECTURE (2 NAT)

| Thành phần | Target Architecture (Chuẩn Production) | Production Demo (Đề xuất tối ưu) | Lý do điều chỉnh |
| :--- | :---: | :---: | :--- |
| **EC2 Backend** | 1x `t3.micro` (Private Subnet 1a) | 1x `t3.micro` (Private Subnet 1a) | Giữ nguyên kiến trúc |
| **EC2 AI Service** | 1x `t3.micro` (Private Subnet 1b) | 1x `t3.micro` (Private Subnet 1b) | Giữ nguyên kiến trúc |
| **Availability Zones** | **2 AZs** (`ap-southeast-1a`, `1b`) | **2 AZs** (`ap-southeast-1a`, `1b`) | Giữ nguyên 2 AZs |
| **Subnets** | **6 Subnets** (2 Public, 2 App, 2 DB) | **6 Subnets** (2 Public, 2 App, 2 DB) | Giữ nguyên 6 Subnets |
| **NAT Gateways** | **2 NAT Gateways** (Mỗi AZ 1 NAT) | **1 Shared NAT Gateway** (Public 1a) | **Tiết kiệm ~$43.37 / tháng** |
| **Application Load Balancer** | 1 ALB Public (2 AZs) | 1 ALB Public (2 AZs) | Giữ nguyên kiến trúc |
| **RDS PostgreSQL** | `db.t3.micro` Single-AZ (2 DB Subnets)| `db.t3.micro` Single-AZ (2 DB Subnets)| Giữ nguyên kiến trúc |
| **S3 + CloudFront OAC** | Private S3 + CloudFront OAC | Private S3 + CloudFront OAC | Giữ nguyên kiến trúc |
| **Route 53 + ACM + WAF** | Private DNS + ACM + WAF v2 | Private DNS + ACM + WAF v2 | Giữ nguyên kiến trúc |
| **Chi phí hàng tháng** | **~$167.24 / tháng** | **~$123.87 / tháng** | **Nằm gọn trong ngân sách $130** |

> 💡 **Kết luận:** Lựa chọn **1 Shared NAT Gateway** là điều chỉnh duy nhất giữa Target Architecture và Production Demo, giúp tổng chi phí 30 ngày ở mức **$123.87 USD**, nằm an toàn dưới trần ngân sách **$130 USD** mà vẫn giữ trọn vẹn 100% các lớp bảo mật, VPC 2 AZ, 6 subnets và private EC2.

---

## 3. BẢNG DỰ TOÁN CHI PHÍ 30 NGÀY CHI TIẾT (PRODUCTION DEMO)

| Hạng mục AWS | Cấu hình & Định lượng | Giá đơn vị | Dự toán 30 ngày (USD) |
| :--- | :--- | :--- | :---: |
| **EC2 Backend** | 1x `t3.micro` (1 GB RAM, 2 vCPU, x86-64) | $0.0132 / giờ * 730 giờ | **$9.64** |
| **EC2 AI Service** | 1x `t3.micro` (1 GB RAM, 2 vCPU, x86-64) | $0.0132 / giờ * 730 giờ | **$9.64** |
| **EBS Storage** | 2x 20 GB gp3 SSD (Mỗi EC2 20 GB) | $0.096 / GB-tháng * 40 GB | **$3.84** |
| **NAT Gateway** | 1 NAT Gateway (Public 1a) + Egress | $0.059 / giờ * 730h + $0.30 data | **$43.37** |
| **Application Load Balancer** | 1 ALB (Public 1a, 1b) + 1 LCU | $0.0252 / giờ * 730h + $5.84 LCU | **$24.24** |
| **RDS PostgreSQL** | `db.t3.micro` Single-AZ + 20 GB gp3 | $0.024 / giờ * 730h + $2.76 storage | **$18.09** |
| **Public IPv4 (NAT GW)** | 1 Elastic IP cho NAT Gateway | $0.005 / giờ * 730 giờ | **$3.65** |
| **Public IPv4 (ALB)** | 2 Public IPs cho ALB Nodes (Dual-AZ) | 2 * $0.005 / giờ * 730 giờ | **$7.30** |
| **Amazon ECR** | 2 Repositories (Backend + AI) ~5 GB | $0.10 / GB-tháng | **$0.50** |
| **Amazon S3** | Static Bucket lưu Frontend SPA (~15 MB) | $0.025 / GB-tháng | **$0.05** |
| **Amazon CloudFront** | CDN phân phối toàn cầu có OAC | Free Tier (1 TB data / tháng) | **$0.00** |
| **AWS WAF** | 1 Web ACL + Managed Rules (Rate limit) | $5.00/ACL + $1.00/Rule + $0.60 | **$6.60** |
| **Route 53 DNS** | 1 Private Hosted Zone (`couplelife.internal`) | $0.50/zone + queries | **$0.90** |
| **Secrets Manager** | 2 Secrets (Backend & AI Service) | 2 * $0.40 / secret / tháng | **$0.85** |
| **CloudWatch & Logs** | 14 days log retention + 2 Alarms | Metrics & Logs | **$1.50** |
| **Data Transfer** | Lưu lượng dữ liệu mạng nội bộ & Internet | ~$1.00 | **$1.00** |
| **TỔNG CHI PHÍ DỰ KIẾN (30 NGÀY)** | | | **~$131.17 USD** |

*(Tương đương khoảng 3.100.000 VNĐ theo tỷ giá 1 USD = 25.000 VNĐ)*

---

## 4. CẤU HÌNH AWS BUDGETS & CẢNH BÁO TỰ ĐỘNG

AWS Budgets được thiết lập theo dõi **Gross Usage Cost** (tổng chi phí thực tế phát sinh trước khi trừ credits) với các ngưỡng cảnh báo gửi email:

| Ngưỡng cảnh báo | Mốc chi phí (USD) | Tỷ lệ % Ngân sách ($130) | Ý nghĩa hành động |
| :---: | :---: | :---: | :--- |
| **Alert 1** | **$50 USD** | 38.46% | Thông báo tiến độ chi tiêu tuần đầu tiên |
| **Alert 2** | **$100 USD** | 76.92% | Cảnh báo giữa kỳ, kiểm tra Cost Explorer |
| **Alert 3** | **$120 USD** | 92.31% | Cảnh báo sắp chạm trần ngân sách mục tiêu |
| **Alert 4** | **$140 USD** | 107.69% | Cảnh báo vượt ngân sách mục tiêu (chạm mốc biên độ $10) |
| **Alert 5 (Emergency)** | **$150 USD** | 115.38% | **Kích hoạt quy trình xem xét hủy khẩn cấp (Emergency Teardown)** |

> ⚠️ **LƯU Ý QUAN TRỌNG VỀ BẢO VỆ CHI PHÍ:**
> - AWS Budgets là dịch vụ cảnh báo thông báo qua email, **không phải là hard spending limit tự động ngắt dịch vụ**.
> - Không sử dụng Reserved Instances hoặc Savings Plans vì cam kết 1 đến 3 năm sẽ gây lãng phí.
> - Dự án tuân thủ lịch trình tự động hủy vào **Ngày thứ 30** để bảo toàn hoàn toàn số tiền credits còn lại.
