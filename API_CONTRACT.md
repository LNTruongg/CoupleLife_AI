# 📡 Couple Assistant — Frontend API Contract

> **Mục đích tài liệu:**  
> Đặc tả chi tiết toàn bộ các RESTful API endpoints, HTTP methods, headers, request/response schemas, cookie authentication và quy chuẩn mã lỗi mà ứng dụng **Frontend React** (`frontend/src/services/**`) đang trực tiếp gọi tới Backend.  
> 
> ⚠️ **LƯU Ý ĐỐI CHIẾU DÀNH CHO NHÓM:**  
> Backend của thành viên nhóm được phát triển độc lập. Nhóm cần đối chiếu tài liệu này với mã nguồn Backend của thành viên và thực hiện **kiểm thử tích hợp thực tế (Integration Testing)** giữa Frontend và Backend trước khi kết luận hai bên tương thích 100%. Tuyệt đối không tự suy đoán tính tương thích nếu chưa chạy thử nghiệm end-to-end.

---

## 🔐 1. Cơ Chế Xác Thực & Quản Lý Phiên (Authentication Architecture)

Frontend Couple Assistant áp dụng mô hình bảo mật Token kép (Dual-Token Pattern):

```
┌────────────────────────────────────────────────────────┐
│                        FRONTEND                        │
├───────────────────────────┬────────────────────────────┤
│   Access Token (JWT)      │   Refresh Token (Cookie)   │
│   • Lưu trong RAM bộ nhớ  │   • HttpOnly Cookie        │
│   • Hết hạn: 30 phút      │   • SameSite = Lax         │
│   • Header: Authorization │   • Secure (trong HTTPS)   │
│     Bearer <token>        │   • Path = /api/v1/auth    │
│   • XSS-Proof (không ghi  │   • CSRF-Defended          │
│     localStorage/cookies) │   • Hạn dùng: 7 ngày       │
└───────────────────────────┴────────────────────────────┘
```

### 1.1 Cơ chế điều phối Token tại Client
1. **Single-flight Refresh Mutex:** Khi nhiều request đồng thời nhận phản hồi `401 Unauthorized`, Frontend chỉ phát duy nhất **1** request `POST /api/v1/auth/refresh`; các request khác tạm xếp hàng chờ đợi token mới được cấp phát rồi tự động retry.
2. **Đồng bộ đa tab (BroadcastChannel):** Sử dụng kênh `couple_auth_channel` để khi 1 tab refresh token thành công, các tab khác đang mở sẽ tự động nhận token mới mà không cần gửi thêm refresh request (tránh vi phạm Replay Defense RFC 9700).

---

## 📐 2. Quy Chuẩn Định Dạng Phản Hồi (Response Standards)

### 2.1 Định dạng phản hồi thành công (Standard Success Envelope)
```json
{
  "status": "success",
  "data": { ... },
  "message": "Thao tác thành công"
}
```
*(Ghi chú: Frontend cũng hỗ trợ nhận trực tiếp object dữ liệu hoặc mảng nếu Backend không bọc trong trường `data`).*

### 2.2 Định dạng phản hồi lỗi (Standard Error Envelope)
Khi trả về HTTP Status code `4xx` hoặc `5xx`, Backend trả về JSON:
```json
{
  "status": "error",
  "errorCode": "INVALID_ARGUMENT",
  "message": "Mô tả nguyên nhân lỗi bằng tiếng Việt hiển thị cho người dùng",
  "details": null
}
```
Trường hợp lỗi Validate dữ liệu đầu vào (`400 Bad Request`):
```json
{
  "status": "error",
  "errorCode": "VALIDATION_FAILED",
  "message": "Dữ liệu đầu vào không hợp lệ",
  "details": {
    "email": "Định dạng email không hợp lệ",
    "password": "Mật khẩu phải có độ dài từ 8 đến 100 ký tự"
  }
}
```

### 2.3 Bảng mã lỗi (Error Codes) Frontend đang xử lý
| HTTP Status | errorCode | Ý nghĩa / Ngữ cảnh |
| :--- | :--- | :--- |
| **400** | `INVALID_ARGUMENT` / `INVALID_REQUEST` | Tham số payload không đúng định dạng hoặc logic vi phạm |
| **400** | `VALIDATION_FAILED` | Lỗi kiểm tra tính hợp lệ dữ liệu (Bean Validation) |
| **401** | `UNAUTHORIZED` / `INVALID_CREDENTIALS` | Sai thông tin đăng nhập hoặc JWT không hợp lệ/hết hạn |
| **403** | `FORBIDDEN` / `ACCESS_DENIED` | Không đủ quyền truy cập tài nguyên |
| **404** | `RESOURCE_NOT_FOUND` | Không tìm thấy User, Quán ăn hoặc Lịch trình |
| **409** | `DUPLICATE_RESOURCE` / `EMAIL_ALREADY_EXISTS` | Email đã tồn tại hoặc quán đã có trong danh sách yêu thích |
| **429** | `TOO_MANY_REQUESTS` | Vượt ngưỡng Rate Limit |
| **500** | `INTERNAL_SERVER_ERROR` | Lỗi máy chủ nội bộ |
| **502 / 504** | `GATEWAY_ERROR` / `TIMEOUT` | Mất kết nối hoặc quá thời gian chờ từ AI Recommendation Service |

---

## 📋 3. Chi Tiết Các Endpoints Theo Phân Hệ

### PHÂN HỆ 1: XÁC THỰC TÀI KHOẢN (AUTHENTICATION)

#### 1.1 Đăng ký tài khoản mới
- **Endpoint:** `POST /api/v1/auth/register`
- **Headers:** `Content-Type: application/json`, `Accept: application/json`
- **Credentials:** `include`
- **Request Body:**
```json
{
  "email": "user@example.com",
  "password": "Password123!",
  "fullName": "Nguyễn Văn A"
}
```
- **Response `200 OK` hoặc `201 Created`:**
  - **Set-Cookie Header:** `refreshToken=...; Path=/api/v1/auth; HttpOnly; SameSite=Lax; Max-Age=604800`
  - **Response Body:**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiJ9...",
  "tokenType": "Bearer",
  "expiresIn": 1800,
  "user": {
    "id": 1,
    "email": "user@example.com",
    "fullName": "Nguyễn Văn A",
    "role": "ROLE_USER",
    "status": "ACTIVE",
    "createdAt": "2026-11-10T14:00:00"
  }
}
```

#### 1.2 Đăng nhập
- **Endpoint:** `POST /api/v1/auth/login`
- **Headers:** `Content-Type: application/json`, `Accept: application/json`
- **Credentials:** `include`
- **Request Body:**
```json
{
  "email": "user@example.com",
  "password": "Password123!"
}
```
- **Response `200 OK`:**
  - **Set-Cookie Header:** `refreshToken=...; Path=/api/v1/auth; HttpOnly; SameSite=Lax; Max-Age=604800`
  - **Response Body:** Tương tự schema đăng ký.

#### 1.3 Làm mới Access Token (Token Rotation)
- **Endpoint:** `POST /api/v1/auth/refresh`
- **Headers:** `Content-Type: application/json`, `Accept: application/json`
- **Credentials:** `include` (tự động đính kèm cookie `refreshToken`)
- **Request Body:** `{}` (hoặc rỗng)
- **Response `200 OK`:**
  - **Set-Cookie Header:** `refreshToken=...; Path=/api/v1/auth; HttpOnly; SameSite=Lax; Max-Age=604800` (Rotation cấp token mới)
  - **Response Body:**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiJ9...",
  "tokenType": "Bearer",
  "expiresIn": 1800
}
```

#### 1.4 Lấy thông tin user hiện tại
- **Endpoint:** `GET /api/v1/auth/me`
- **Headers:** `Authorization: Bearer <accessToken>`
- **Response `200 OK`:**
```json
{
  "userId": 1,
  "email": "user@example.com",
  "fullName": "Nguyễn Văn A",
  "roles": ["ROLE_USER"]
}
```

#### 1.5 Đăng xuất phiên hiện tại
- **Endpoint:** `POST /api/v1/auth/logout`
- **Headers:** `Authorization: Bearer <accessToken>`
- **Credentials:** `include`
- **Request Body:** `{}`
- **Response `200 OK`:** Xóa cookie `refreshToken` (Set-Cookie: `refreshToken=; Max-Age=0`).

#### 1.6 Đăng xuất tất cả thiết bị
- **Endpoint:** `POST /api/v1/auth/logout-all`
- **Headers:** `Authorization: Bearer <accessToken>`
- **Request Body:** `{}`
- **Response `200 OK`:** Thu hồi toàn bộ refresh token thuộc sở hữu của user.

---

### PHÂN HỆ 2: HỒ SƠ CÁ NHÂN & ẢNH ĐẠI DIỆN (USER PROFILE & AVATAR)

#### 2.1 Lấy thông tin hồ sơ
- **Endpoint:** `GET /api/v1/users/profile`
- **Headers:** `Authorization: Bearer <accessToken>`
- **Response `200 OK`:**
```json
{
  "id": 1,
  "email": "user@example.com",
  "fullName": "Nguyễn Văn A",
  "displayName": "Anh An",
  "bio": "Thích hẹn hò lãng mạn tại các quán cafe rooftop",
  "avatarUrl": "/uploads/avatars/avatar_user_1.webp",
  "phoneNumber": "0901234567",
  "role": "ROLE_USER",
  "status": "ACTIVE",
  "createdAt": "2026-11-10T14:00:00"
}
```

#### 2.2 Cập nhật hồ sơ
- **Endpoint:** `PUT /api/v1/users/profile`
- **Headers:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Request Body:**
```json
{
  "displayName": "Anh An Cà Phê",
  "bio": "Cập nhật tiểu sử hẹn hò mới",
  "phoneNumber": "0987654321"
}
```
- **Response `200 OK`:** Trả về đối tượng `UserProfile` đã cập nhật.

#### 2.3 Đổi mật khẩu
- **Endpoint:** `PUT /api/v1/users/password`
- **Headers:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Request Body:**
```json
{
  "oldPassword": "Password123!",
  "newPassword": "NewStrongPassword456!",
  "confirmPassword": "NewStrongPassword456!"
}
```
- **Response `200 OK`:**
```json
{
  "message": "Đổi mật khẩu thành công"
}
```

#### 2.4 Tải lên ảnh đại diện
- **Endpoint:** `POST /api/v1/users/avatar`
- **Headers:** `Authorization: Bearer <accessToken>`
- **Content-Type:** `multipart/form-data`
- **Form Param Key:** `avatar` (File nhị phân JPG, PNG hoặc WebP, dung lượng $\le$ 5MB)
- **Response `200 OK`:**
```json
{
  "avatarUrl": "/uploads/avatars/avatar_user_1_1794309984.webp",
  "filename": "avatar_user_1_1794309984.webp",
  "fileSize": 124560,
  "contentType": "image/webp"
}
```

#### 2.5 Phục vụ ảnh đại diện tĩnh
- **Endpoint:** `GET /uploads/avatars/{filename}`
- **Quyền:** Public
- **Response:** Binary image với Content-Type tương ứng (`image/jpeg`, `image/png`, `image/webp`).

---

### PHÂN HỆ 3: QUÁN ĂN YÊU THÍCH (FAVORITE RESTAURANTS)

#### 3.1 Lấy danh sách quán yêu thích
- **Endpoint:** `GET /api/v1/users/favorites?page=0&size=20&sort=createdAt,desc`
- **Headers:** `Authorization: Bearer <accessToken>`
- **Response `200 OK`:**
```json
[
  {
    "id": 10,
    "restaurant_id": "r_891fa1188665",
    "restaurant_name": "Nhà Hàng Bistrot De Saigon",
    "district": "Quận 1",
    "address": "123 Đồng Khởi, Phường Bến Nghé, Quận 1",
    "category": "Nhà hàng Pháp, Hẹn hò lãng mạn",
    "image_url": "/media/hero-card-1.jpg",
    "price_min": 250000,
    "price_max": 750000,
    "community_stars": 4.8,
    "created_at": "2026-11-10T15:00:00"
  }
]
```

#### 3.2 Thêm quán yêu thích
- **Endpoint:** `POST /api/v1/users/favorites`
- **Headers:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Request Body:**
```json
{
  "restaurant_id": "r_891fa1188665",
  "restaurant_name": "Nhà Hàng Bistrot De Saigon",
  "district": "Quận 1",
  "address": "123 Đồng Khởi, Phường Bến Nghé, Quận 1",
  "category": "Nhà hàng Pháp",
  "image_url": "/media/hero-card-1.jpg",
  "price_min": 250000,
  "price_max": 750000,
  "community_stars": 4.8
}
```
- **Response `200 OK` hoặc `201 Created`:** Trả về `FavoriteRestaurantItem` vừa tạo.
- **Xử lý trùng lặp:** Nếu quán đã tồn tại trong danh sách của user, trả về `409 Conflict` kèm mã `DUPLICATE_FAVORITE`.

#### 3.3 Xóa quán yêu thích
- **Endpoint:** `DELETE /api/v1/users/favorites/{id}`
- **Headers:** `Authorization: Bearer <accessToken>`
- **Path Param:** `{id}` là ID của bản ghi yêu thích hoặc `restaurant_id`.
- **Response `200 OK` hoặc `204 No Content`**.

---

### PHÂN HỆ 4: LỊCH TRÌNH ĐÃ LƯU (SAVED ITINERARIES)

#### 4.1 Lấy danh sách lịch trình đã lưu
- **Endpoint:** `GET /api/v1/users/itineraries?page=0&size=10&sort=createdAt,desc`
- **Headers:** `Authorization: Bearer <accessToken>`
- **Response `200 OK`:**
```json
[
  {
    "id": 5,
    "title": "Hẹn Hò Cuối Tuần Quận 1",
    "trip_date": "2026-11-14",
    "start_time": "18:00",
    "total_stops": 3,
    "total_cost_min": 600000,
    "total_cost_max": 1500000,
    "total_distance_km": 4.2,
    "created_at": "2026-11-10T16:30:00"
  }
]
```

#### 4.2 Lấy chi tiết lịch trình kèm snapshot JSON
- **Endpoint:** `GET /api/v1/users/itineraries/{id}`
- **Headers:** `Authorization: Bearer <accessToken>`
- **Response `200 OK`:**
```json
{
  "id": 5,
  "title": "Hẹn Hò Cuối Tuần Quận 1",
  "trip_date": "2026-11-14",
  "start_time": "18:00",
  "total_stops": 3,
  "total_cost_min": 600000,
  "total_cost_max": 1500000,
  "total_distance_km": 4.2,
  "itinerary_data": {
    "title": "Hành trình ẩm thực Quận 1",
    "total_cost_estimate": { "min": 600000, "max": 1500000 },
    "stops": [
      {
        "stop_order": 1,
        "role": "dinner",
        "restaurant_id": "r_891fa1188665",
        "name": "Nhà Hàng Bistrot De Saigon",
        "district": "Quận 1",
        "latitude": 10.7769,
        "longitude": 106.7009,
        "price_min": 250000,
        "price_max": 750000,
        "est_duration_min": 90
      }
    ]
  },
  "created_at": "2026-11-10T16:30:00",
  "updated_at": "2026-11-10T16:30:00"
}
```

#### 4.3 Lưu lịch trình mới
- **Endpoint:** `POST /api/v1/users/itineraries`
- **Headers:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Request Body:**
```json
{
  "title": "Hành Trình Lãng Mạn",
  "trip_date": "2026-11-14",
  "start_time": "18:00",
  "total_stops": 3,
  "total_cost_min": 600000,
  "total_cost_max": 1500000,
  "total_distance_km": 4.2,
  "itinerary_data": { ... }
}
```
- **Response `200 OK` hoặc `201 Created`:** Trả về đối tượng `SavedItineraryDetail`.

#### 4.4 Xóa lịch trình
- **Endpoint:** `DELETE /api/v1/users/itineraries/{id}`
- **Headers:** `Authorization: Bearer <accessToken>`
- **Response `200 OK` hoặc `204 No Content`**.

---

### PHÂN HỆ 5: GỢI Ý ĐỊA ĐIỂM & SINH LỊCH TRÌNH (AI ENGINE INTEGRATION)

Frontend gọi tới Backend Spring Boot, sau đó Backend gọi chuyển tiếp tới AI Service FastAPI:

#### 5.1 Gợi ý địa điểm hẹn hò cho cặp đôi
- **Endpoint:** `POST /api/v1/recommendations`
- **Headers:** `Content-Type: application/json`, `Accept: application/json`
- **Request Body:**
```json
{
  "query": "ăn tối lãng mạn view đẹp",
  "person_a": {
    "name": "Anh",
    "district": "Quận 1",
    "latitude": 10.7769,
    "longitude": 106.7009,
    "budget_max": 500000,
    "weights": {
      "couple_score": 0.3,
      "price_fit": 0.2,
      "distance_km": 0.2,
      "semantic_match": 0.3
    }
  },
  "person_b": {
    "name": "Em",
    "district": "Bình Thạnh",
    "latitude": 10.8030,
    "longitude": 106.7118,
    "budget_max": 400000,
    "weights": {
      "couple_score": 0.4,
      "price_fit": 0.2,
      "distance_km": 0.1,
      "semantic_match": 0.3
    }
  },
  "limit": 10,
  "use_llm": false,
  "sandbox_v1": false
}
```
- **Response `200 OK`:**
```json
{
  "status": "success",
  "message": "Gợi ý thành công",
  "data": {
    "query_summary": {
      "parsed_districts": ["Quận 1", "Bình Thạnh"],
      "shared_budget": 400000,
      "fairness_score": 0.92,
      "semantic_query": "ăn tối lãng mạn view đẹp"
    },
    "items": [
      {
        "rank": 1,
        "restaurant_id": "r_891fa1188665",
        "name": "Nhà Hàng Bistrot De Saigon",
        "district": "Quận 1",
        "address": "123 Đồng Khởi, Quận 1",
        "latitude": 10.7769,
        "longitude": 106.7009,
        "price_min": 250000,
        "price_max": 750000,
        "community_stars": 4.8,
        "review_count": 128,
        "opening_hours": "17:00 - 22:30",
        "category": "Nhà hàng Pháp",
        "group_score": 0.865,
        "food_score": 0.88,
        "date_score": 0.91,
        "tradeoff_label": "Hài hòa cả hai",
        "explanation": "Không gian lãng mạn, vị trí thuận tiện di chuyển cho cả hai bạn.",
        "highlight_aspects": ["lãng mạn", "view đẹp", "món ăn ngon"]
      }
    ]
  }
}
```

#### 5.2 Sinh lịch trình 2-3 chặng
- **Endpoint:** `POST /api/v1/itineraries/generate`
- **Headers:** `Content-Type: application/json`
- **Request Body:**
```json
{
  "fixed_restaurant_id": "r_891fa1188665",
  "num_stops": 3,
  "trip_date": "2026-11-14",
  "start_time": "18:00",
  "budget": 1000000,
  "companion_districts": ["Quận 1", "Quận 3"],
  "companion_categories": ["cafe", "dessert"],
  "user_location": {
    "latitude": 10.7769,
    "longitude": 106.7009
  }
}
```
- **Response `200 OK`:**
```json
{
  "status": "success",
  "data": {
    "title": "Hành trình 3 Điểm Hẹn",
    "total_stops": 3,
    "total_cost_estimate": { "min": 600000, "max": 1200000 },
    "total_distance_km": 3.8,
    "stops": [
      {
        "stop_order": 1,
        "role": "dinner",
        "restaurant_id": "r_891fa1188665",
        "name": "Nhà Hàng Bistrot De Saigon",
        "district": "Quận 1",
        "latitude": 10.7769,
        "longitude": 106.7009,
        "price_min": 250000,
        "price_max": 750000,
        "est_duration_min": 90
      },
      {
        "stop_order": 2,
        "role": "coffee",
        "restaurant_id": "r_123456789abc",
        "name": "Rooftop Saigon View Cafe",
        "district": "Quận 1",
        "latitude": 10.7785,
        "longitude": 106.7032,
        "price_min": 50000,
        "price_max": 120000,
        "est_duration_min": 60
      }
    ]
  }
}
```

#### 5.3 Health Check Endpoints
- `GET /api/v1/recommendations/health`
- `GET /api/v1/itineraries/health`
- **Response `200 OK`:**
```json
{
  "status": "UP",
  "service": "couple-assistant-backend",
  "endpoint": "/api/v1/recommendations"
}
```

---

## 🌐 4. Cấu Hình CORS (Cross-Origin Resource Sharing)

Để Frontend có thể gửi và nhận cookie `refreshToken` và Header `Authorization`, Backend **BẮT BUỘC** cấu hình:

- `allow-credentials: true` *(Lưu ý: Khi bật cờ này, `allowed-origins` không được dùng ký tự đại diện `*` mà phải chỉ định chính xác origin).*
- `allowed-origins`:
  - `http://localhost:5173`
  - `http://127.0.0.1:5173`
  - `http://localhost:8088`
  - `http://127.0.0.1:8088`
- `allowed-origin-patterns`:
  - `https://*.trycloudflare.com` (phục vụ chia sẻ qua tunnel)
- `allowed-methods`: `GET, POST, PUT, DELETE, OPTIONS`
- `allowed-headers`: `Content-Type, Accept, Origin, Authorization, X-Requested-With`
- `exposed-headers`: `Set-Cookie`

---

## ⚠️ 5. Khuyến Nghị Kiểm Thử Tích Hợp (Integration Checklist)

Khi thành viên nhóm ghép nối Backend riêng với Frontend này, hãy thực hiện kiểm thử theo trình tự:

- [ ] **Test 1 — Auth Flow:** Đăng ký $\rightarrow$ Đăng nhập $\rightarrow$ Đọc cookie `refreshToken` trong tab Application $\rightarrow$ F5 reload xem session có tự khôi phục không.
- [ ] **Test 2 — Token Refresh:** Chờ hoặc cố tình gửi access token hết hạn để kiểm tra `POST /api/v1/auth/refresh` có cấp token mới không gián đoạn không.
- [ ] **Test 3 — Multi-tab:** Mở 2 tab Chrome cùng đăng nhập 1 user, F5 luân phiên để xác nhận Replay Defense không ngắt phiên hợp lệ.
- [ ] **Test 4 — Avatar Upload:** Upload ảnh đại diện JPG/PNG/WebP, kiểm tra file được lưu và hiển thị đúng qua `GET /uploads/avatars/...`.
- [ ] **Test 5 — Favorites & Itinerary Save:** Thêm quán yêu thích, tạo lịch trình $\rightarrow$ Lưu $\rightarrow$ Mở trang Profile đối chiếu danh sách $\rightarrow$ Xóa.
- [ ] **Test 6 — AI Proxy:** Frontend gọi `/api/v1/recommendations`, Backend chuyển tiếp sang FastAPI `:8000` và trả về đúng schema.

