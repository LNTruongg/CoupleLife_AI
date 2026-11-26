# 💑 CoupleLife AI — AI-Powered Dating & Itinerary Platform

> Nền tảng gợi ý địa điểm hẹn hò và lập lịch trình thông minh dành cho các cặp đôi tại TP. Hồ Chí Minh, kết hợp thuật toán AI Recommendation Engine (TOPSIS + Cloudflare BGE-M3 Semantic Search + ABSA) và Frontend React hiện đại chuẩn phong cách *Warm Light Saigon*.
> 
> **Production Repository:** `https://github.com/LNTruongg/CoupleLife-AI` (Private)  
> **Target Deployment:** AWS Singapore (`ap-southeast-1`) — 2-Tier Private EC2, RDS PostgreSQL, ALB, S3 + CloudFront OAC, WAF v2.

---

## ☁️ Kiến Trúc Production AWS (2-Tier Private EC2 Architecture)

Dự án được chuẩn bị sẵn sàng cho việc triển khai trên AWS Singapore (`ap-southeast-1`) với Infrastructure as Code (Terraform) hoàn chỉnh:

```
[ Internet / End Users ]
           │
           ▼
[ CloudFront CDN + AWS WAF v2 ]
           │ (HTTPS / OAC)
           ├── /* (Static SPA) ─────────► [ Private S3 Bucket ]
           └── /api/* (REST API) ──────► [ Application Load Balancer (Public Subnets) ]
                                                        │
                                                        ▼ (Port 8080)
                                         [ Backend EC2 (Private Subnet 1a) ]
                                            ├── Internal DNS (ai.couplelife.internal:8000) ──► [ AI Service EC2 (Private Subnet 1b) ]
                                            ├── PostgreSQL (Port 5432) ─────────────────────► [ RDS PostgreSQL 17 (Private DB Subnet) ]
                                            └── HTTPS Outbound ─────────────────────────────► [ Shared NAT Gateway (Public Subnet 1a) ]
```

- **Mã nguồn Terraform:** Xem tại [deploy/aws/terraform/](deploy/aws/terraform/)
- **Kế hoạch Chi phí 30 ngày:** Xem tại [deploy/aws/cost-plan.md](deploy/aws/cost-plan.md)
- **Sổ tay Vận hành:** Xem tại [deploy/aws/OPERATIONS_RUNBOOK.md](deploy/aws/OPERATIONS_RUNBOOK.md)
- **Hướng dẫn Hủy Tài nguyên:** Xem tại [deploy/aws/TEARDOWN_GUIDE.md](deploy/aws/TEARDOWN_GUIDE.md)

---

## 🏗️ Kiến Trúc Kho Mã Nguồn Nhóm (Repository Architecture)

Repository này chứa hai phân hệ chính cùng tài liệu hợp đồng giao tiếp API:

```
[ Frontend (React 19 + Vite) ] :5173
            │
            ▼ (Giao tiếp theo API_CONTRACT.md)
[ Backend của Thành viên Nhóm ] :8080
            │
            ▼ (Internal REST / Bearer Token)
[ AI Service (Python FastAPI) ] :8000
```

1. **Frontend (`frontend/`)**: Giao diện người dùng React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Leaflet Maps, Framer Motion/Gsap.
2. **AI Recommendation Service (`ai-service/`)**: Dịch vụ AI cốt lõi sử dụng Python 3.10+, FastAPI, BAAI/bge-m3 Embedding, FAISS Vector Search, TOPSIS Multi-Criteria Decision Making, ABSA (Aspect-Based Sentiment Analysis).
3. **API Contract (`API_CONTRACT.md`)**: Bản đặc tả chi tiết toàn bộ các RESTful API endpoints, request/response schema, HttpOnly cookie auth và quy chuẩn mã lỗi mà Frontend đang gọi để thành viên nhóm đối chiếu khi tích hợp Backend riêng.

---

## 📋 Yêu Cầu Môi Trường (System Prerequisites)

Trước khi bắt đầu, các thành viên nhóm cần chuẩn bị:

| Công cụ | Mô tả | Phiên bản khuyến nghị |
| :--- | :--- | :--- |
| **Node.js** | JavaScript Runtime | `v18.x` hoặc `v20.x` LTS (kèm `npm 9+`) |
| **Python** | Python Runtime | `Python 3.10` hoặc `Python 3.11` (64-bit) |
| **Git** | Quản lý mã nguồn | `Git 2.40+` |

---

## 🚀 Hướng Dẫn Cài Đặt & Khởi Chạy

### 1. Cấu hình & Chạy AI Recommendation Service (FastAPI)

AI Service cung cấp toàn bộ năng lực tìm kiếm ngữ nghĩa, tính điểm hài hòa cặp đôi và gợi ý lịch trình.

#### Bước 1.1: Khởi tạo Virtual Environment & Cài dependencies
```bash
cd ai-service

# Tạo virtual environment
python -m venv .venv

# Kích hoạt venv:
# Trên Linux/macOS:
source .venv/bin/activate
# Trên Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# Trên Windows CMD:
.\.venv\Scripts\activate.bat

# Nâng cấp pip và cài đặt thư viện:
pip install --upgrade pip
pip install -r requirements.txt
```

#### Bước 1.2: Khởi chạy FastAPI Server
```bash
python -m uvicorn server:app --host 127.0.0.1 --port 8000 --reload
```
- Khi khởi động lần đầu, ứng dụng sẽ tải mô hình embedding `BAAI/bge-m3` vào cache (`~/.cache/huggingface`) và nạp vector index cho 853 quán ăn.
- Kiểm tra sức khỏe AI Engine: Truy cập `http://127.0.0.1:8000/health`.

---

### 2. Cấu hình & Chạy Frontend (React + Vite)

```bash
cd frontend

# Cài đặt dependencies
npm install

# Khởi chạy Vite Dev Server
npm run dev
```
- Frontend lắng nghe tại: `http://localhost:5173`.
- File `frontend/vite.config.ts` đã cấu hình sẵn proxy chuyển tiếp tự động mọi request `/api/*` về Backend cổng `8080` (`http://127.0.0.1:8080`).

---

### 3. Tích Hợp Backend Của Thành Viên Nhóm

Thành viên phát triển Backend khởi chạy server trên cổng `8080`.
- Đối chiếu toàn bộ API endpoints, HTTP methods, authentication headers, cookies và error codes tại tài liệu:
  👉 **[API_CONTRACT.md](./API_CONTRACT.md)**
- Đảm bảo Backend cấu hình CORS với `allowCredentials: true` và cho phép origin `http://localhost:5173`.
- Thực hiện kiểm thử tích hợp thực tế theo checklist ở cuối file `API_CONTRACT.md`.

---

## 🔌 Bảng Cổng Dịch Vụ Mặc Định (Port Mapping)

| Dịch vụ | Cổng mặc định | URL kiểm tra | Ghi chú |
| :--- | :--- | :--- | :--- |
| **Frontend Dev** | `5173` | `http://localhost:5173` | Giao diện người dùng |
| **Backend Nhóm** | `8080` | `http://localhost:8080` | Tự phát triển theo `API_CONTRACT.md` |
| **FastAPI Engine** | `8000` | `http://127.0.0.1:8000/health` | AI Service nội bộ |
| **Production Preview** | `8088` | `http://127.0.0.1:8088` | `node scripts/demo-proxy-server.mjs` |

---

## 🌿 Quy Trình Git & Làm Việc Nhóm (Team Workflow)

1. **Nhánh chính (`main`)**: Chỉ chứa mã nguồn ổn định, đã qua review và kiểm thử. Không commit trực tiếp lên `main`.
2. **Quy trình tạo nhánh tính năng (`feature branches`)**:
   - `feature/ten-tinh-nang`
   - `fix/ten-loi`
   - `refactor/ten-thanh-phan`
   ```bash
   git checkout main
   git pull origin main
   git checkout -b feature/your-feature-name
   ```
3. **Pull Request (PR)**:
   - Trước khi tạo PR, chạy kiểm thử cục bộ:
     - Frontend: `npm run build`
     - AI Service: `pytest`
   - Cần tối thiểu **1 code review** trước khi merge vào `main`.

---

## 📄 Bản Quyền & Giấy Phép
Dự án được phát triển nội bộ cho Couple Assistant. Mọi quyền được bảo lưu.
