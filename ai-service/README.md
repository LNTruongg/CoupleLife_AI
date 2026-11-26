# 💑 Couple Assistant: gợi ý quán hẹn hò ở TP.HCM

Ứng dụng gợi ý **quán ăn / cafe ở TP.HCM cho cặp đôi đi hẹn hò**. Quán được chọn phải **vừa ngon vừa hợp hẹn hò**,
và kết quả **cân bằng sở thích của cả hai người**. Ví dụ, người thích yên tĩnh đi với người thích sôi động thì
hệ thống tìm quán mà không ai phải chịu thiệt quá nhiều.

Bạn chỉ cần hỏi bằng tiếng Việt tự nhiên, ví dụ *"chỗ ăn tối lãng mạn Quận 3 dưới 800k cho 2 người"*. Hệ thống trả về
top quán kèm lý do vì sao hợp. Lý do chỉ dựa trên review thật, không bịa quán, giá hay địa chỉ.

---

## 1. Công dụng chính

| Tính năng | Mô tả |
|---|---|
| Hỏi bằng câu tự nhiên | Tự hiểu quận, ngân sách (cho 1 hay 2 người), món, không khí mong muốn, và mức quan tâm riêng của từng người |
| "Vừa ngon vừa hợp hẹn hò" | Mỗi quán có `food_score` (đồ ăn) và `date_score` (lãng mạn, yên tĩnh, view, riêng tư, không gian), tính từ khoảng 21 nghìn review |
| Công bằng cho cả hai | Xếp hạng riêng cho từng người (theo vị trí, ngân sách, ưu tiên), rồi gộp bằng `0,5 × trung bình + 0,5 × điểm của người kém hài lòng hơn` |
| Tính cách (tùy chọn) | Bảng hỏi 14 câu (Big Five BFI-10 + 4 câu sở thích hẹn hò) điều chỉnh nhẹ kết quả. Chỉ lưu khi người dùng đồng ý, xóa được |
| Lời giải thích | LLM chạy local viết lý do cho từng quán, có bộ kiểm tra chống bịa |
| Học từ phản hồi | Thích / không thích sẽ cập nhật hồ sơ, và ghi lại dữ liệu để sau này huấn luyện mô hình xếp hạng |
| Thêm quán an toàn | Nhập quán/review mới mà không làm hỏng hệ thống: kiểm tra dữ liệu, chống trùng, có backup |
| Chống review ảo | Phát hiện quán "bơm" review 10 điểm hàng loạt và hạ trọng số của chúng |

**Dữ liệu kèm theo:** 853 quán toàn TP.HCM, 20.924 review đã làm sạch (nguồn Foody / ShopeeFood).

---

## 2. Cấu trúc thư mục

```
CoupleAssistant_Package/
├── README.md                ← file này
├── requirements.txt         ← thư viện Python cần cài
├── app_cli.py               ← ⭐ DÙNG NGAY: hỏi gợi ý trên terminal
├── smoke_test.py            ← kiểm tra nhanh toàn bộ hệ thống (12 bài, báo ĐẠT/LỖI)
├── recommend.py             ← hàm recommend() — lõi để gắn vào web/API
├── config.py                ← mọi đường dẫn + tham số (sửa ở đây)
│
├── stage1_clean.py          ← GĐ1  làm sạch dữ liệu, restaurant_id, Bayesian rating
├── stage2_embed.py          ← GĐ2  embedding review + chỉ mục tìm kiếm ngữ nghĩa
├── stage3_label.py          ← GĐ3a LLM gán nhãn cảm xúc theo khía cạnh (ABSA)
├── stage3_scores.py         ← GĐ3b food_score, date_score, couple_score
├── stage4_rank.py           ← GĐ4  demo xếp hạng TOPSIS cho hai người
├── stage5_personality.py    ← GĐ5  demo bảng hỏi tính cách
├── stage6_demo.py           ← GĐ6  demo LLM hiểu câu hỏi + giải thích + phản hồi
├── ingest.py                ← GĐ7  NHẬP QUÁN / REVIEW MỚI
├── stage7_test_ingest.py    ←      kiểm thử ingest trên bản sao dữ liệu
├── evaluate.py              ←      đánh giá Recall@10 / NDCG@10
│
├── common.py  ratings.py  scoring.py  semantic.py  vector_store.py      (thư viện nội bộ)
├── absa.py  llm.py  query_parser.py  explainer.py  ranker.py
├── personality.py  feedback.py
├── tools/GOPDATA.py         ← script gộp review gốc (chỉ để tham khảo)
│
└── data/
    ├── raw/                 ← dữ liệu gốc: restaurants_hcm_fixed.csv, reviews_merged.csv
    ├── clean/               ← dữ liệu đã xử lý: quán, review, điểm, tính chất quán
    ├── index/               ← chỉ mục embedding (có phiên bản, file CURRENT trỏ bản đang dùng)
    ├── absa/                ← nhãn LLM, bộ phân loại khía cạnh, file kiểm tra tay 200 dòng
    ├── eval/                ← 40 câu truy vấn đánh giá + nhãn + kết quả
    └── staging/_template/   ← MẪU file CSV để nhập quán / review mới
```

Gói đã có sẵn dữ liệu đã xử lý (điểm, chỉ mục), nên **không cần chạy lại pipeline** mới dùng được.

---

## 3. Cài đặt (Windows)

Yêu cầu: **Python 3.12 trở lên** (đã chạy thử trên 3.14), khoảng 8 GB trống. GPU NVIDIA giúp nhanh hơn nhưng không bắt buộc.

```powershell
cd CoupleAssistant_Package
python -m venv .venv
.venv\Scripts\activate

# PyTorch: có GPU NVIDIA thì dùng dòng đầu, không có thì dòng thứ hai
pip install torch --index-url https://download.pytorch.org/whl/cu128
# pip install torch --index-url https://download.pytorch.org/whl/cpu

pip install -r requirements.txt
```

- Lần chạy đầu sẽ **tự tải model embedding `BAAI/bge-m3` (khoảng 2,3 GB)** vào `.cache/huggingface/` trong thư mục này.
- **LLM (tùy chọn nhưng nên có):** cài [Ollama](https://ollama.com), rồi chạy `ollama pull qwen3:8b` (khoảng 5 GB).
  Không có Ollama thì thêm `--no-llm`: hệ thống vẫn chạy, chỉ là hiểu câu hỏi bằng luật và giải thích theo mẫu câu.

**Kiểm tra cài đặt:** chạy `python smoke_test.py`. Lệnh này chạy 12 bài kiểm tra (dữ liệu, tìm kiếm, xếp hạng, tính cách,
chống bịa, LLM, nhập quán mới, đánh giá) và báo ĐẠT/LỖI, mất khoảng 3 phút. Thêm `--quick` để chạy nhanh khoảng 1 phút,
hoặc `--no-llm` nếu chưa cài Ollama.

---

## 4. Dùng nhanh ⭐

```powershell
# Hỏi một câu
python app_cli.py "chỗ ăn tối lãng mạn Quận 3 dưới 800k cho 2 người"

# Không có Ollama
python app_cli.py "cafe yên tĩnh để trò chuyện, tầm 100k/người" --no-llm

# Có vị trí hai người (vĩ độ,kinh độ) -> tính khoảng cách, ưu tiên quán ở giữa
python app_cli.py "lẩu ấm cúng ngày mưa" --loc-a 10.7769,106.7009 --loc-b 10.8494,106.7537

# Hỏi liên tục (gõ q để thoát)
python app_cli.py
```

Kết quả mẫu:

```
Hiểu câu hỏi: quận=['Quận 1'] | ngân sách/người=100,000đ | tìm: "cafe yên tĩnh"

#1 Highlands Coffee - Trà, Cà Phê & Bánh - Liberty Phạm Ngũ Lão  [Quận 1, 9k-65k]  điểm 0.89
   187 Phạm Ngũ Lão, P. Phạm Ngũ Lão, Quận 1, TP. HCM
   -> vừa ngon vừa hợp hẹn hò
   ... Điểm nổi bật theo review: món ăn ngon, view đẹp, yên tĩnh ...
```

**Mẹo viết câu hỏi:** ghi rõ quận ("Quận 1", "Bình Thạnh", "Thủ Đức"), ngân sách ("200k/người", "1tr cho 2 người"),
không khí ("yên tĩnh", "lãng mạn", "view đẹp"), món ("lẩu", "sushi"). Nếu viết "dưới 400k" mà không nói rõ cho 1 hay
2 người, hệ thống hiểu là tổng cho 2 người và sẽ báo giả định này.

### Dùng trong code (gắn vào web / API)

```python
from ranker import Person
from recommend import recommend

an   = Person("An",   location=(10.7769, 106.7009), budget_max=400_000)
binh = Person("Binh", location=(10.8494, 106.7537), budget_max=300_000)
res = recommend("ăn tối lãng mạn, yên tĩnh", an, binh, k=5)        # use_llm=False nếu không có Ollama
for it in res["items"]:
    print(it["rank"], it["name"], it["group_score"], it["explanation"])
```

Muốn dùng tính cách: tạo hồ sơ bằng `personality.build_profile(answers)` (câu hỏi nằm trong `personality.QUESTIONS`)
rồi truyền `profiles={"An": hồ_sơ_An, "Binh": hồ_sơ_Bình}`. Chỉ truyền hồ sơ của người **đã đồng ý**.

---

## 5. Thêm quán / review mới

1. Chép mẫu `data/staging/_template/` thành thư mục mới, ví dụ `data/staging/dot_thang11/`, rồi điền:
   - `restaurants.csv`: bắt buộc `name`, `address`. Nên có `latitude`, `longitude`, `price_min`/`price_max`
     hoặc `price_text` (ví dụ "50.000đ - 200.000đ"), `category`, `opening_hours`.
   - `reviews.csv`: bắt buộc `review_text` + (`restaurant_id` **hoặc** `restaurant_name` + `restaurant_address`).
     Có thể thêm `rating`, `rating_scale` (5 hoặc 10), `review_date`.
2. Kiểm tra trước, chưa ghi gì: `python ingest.py data/staging/dot_thang11 --dry-run`
3. Nhập thật: `python ingest.py data/staging/dot_thang11`

**Cơ chế an toàn:**
- Dòng lỗi (ngoài TP.HCM, thiếu tên, review rỗng, quán không tồn tại) bị từ chối và ghi vào `rejected.csv`.
- Nếu hơn 30% số dòng bị lỗi thì **hủy cả đợt**.
- Mỗi quán có mã cố định = hash(tên + số nhà/đường), nên **chạy lại cùng đợt không bị nhân đôi**.
- Dữ liệu cũ được backup vào `data/backup/<thời điểm>/`. File được ghi kiểu "ghi tạm rồi tráo", nên không bao giờ bị ghi dở.
- Chỉ tính embedding cho dữ liệu mới. Điểm của quán cũ giữ nguyên.
- Quán mới ít review: điểm được kéo về mức trung bình, cộng thêm một chút "điểm quán mới" trong 60 ngày đầu.

**Định kỳ (ví dụ mỗi tuần)**, chạy `python ingest.py --recompute` để tính lại tham số chấm điểm cho toàn bộ dữ liệu.
Có thể đặt lịch bằng Windows Task Scheduler.

---

## 6. Chạy lại toàn bộ từ dữ liệu gốc (không bắt buộc)

| Bước | Lệnh | Thời gian ước tính |
|---|---|---|
| 1. Làm sạch + mã quán + rating Bayes | `python stage1_clean.py` | < 1 phút |
| 2. Embedding + chỉ mục | `python stage2_embed.py` | khoảng 2 phút (GPU) / 30+ phút (CPU) |
| 3a. LLM gán nhãn khía cạnh | `python stage3_label.py` rồi `python stage3_label.py --expand` | khoảng 2 giờ (cần Ollama) |
| 3b. Điểm quán | `python stage3_scores.py` | < 1 phút |
| 5. Tính chất quán (cho tính cách) | `python stage5_personality.py` | < 1 phút |
| Đánh giá | `python evaluate.py` | khoảng 20 phút (cần Ollama) |

Các bước 4, 5, 6 cũng là demo: chạy để xem cách xếp hạng hai người, tính cách và giải thích hoạt động.

---

## 7. Hệ thống chấm điểm thế nào (tóm tắt)

1. **Rating Bayes:** `(n·trung_bình + 10·C)/(n + 10)`, với C ≈ 6,97 là trung bình toàn bộ quán. Quán ít review bị kéo về C.
   Mỗi quán chỉ tính tối đa 3 review/ngày, và quán nghi "bơm" review bị giảm trọng số.
2. **ABSA:** LLM (qwen3:8b) gán nhãn khen/chê cho 8 khía cạnh (món ăn, không gian, yên tĩnh, lãng mạn, view, riêng tư,
   phục vụ, giá) trên 5.634 review. Một bộ phân loại trên embedding gán nhãn cho phần review còn lại.
3. **food_score / date_score (0–1)** tính từ các khía cạnh trên. `couple_score = food^0,5 × date^0,5`, chỉ giữ quán đạt
   food ≥ 0,55 và date ≥ 0,5; nếu quá ít quán đạt thì hạ ngưỡng dần và gắn nhãn "đánh đổi".
4. **Tìm kiếm ngữ nghĩa:** model `bge-m3` so câu hỏi với từng review, điểm của quán là trung bình 3 review khớp nhất.
5. **TOPSIS** cho từng người với các tiêu chí: couple_score, độ khớp câu hỏi, giá so với ngân sách chung, khoảng cách,
   độ hợp tính cách. Sau đó gộp hai người bằng `0,5 × trung bình + 0,5 × min`.
6. **LLM** chỉ dùng để hiểu câu hỏi và viết lời giải thích. **Thứ hạng do công thức quyết định** nên cùng đầu vào
   luôn cho cùng kết quả.

**Kết quả đánh giá** (40 câu hỏi mẫu, nhãn do LLM chấm, đọc kèm mục 10):

| Phiên bản | Recall@10 | NDCG@10 |
|---|---|---|
| Chỉ dựa vào rating | 0,48 | 0,39 |
| + Tìm kiếm ngữ nghĩa | 0,67 | 0,56 |
| + Phân tích khía cạnh (hệ thống đầy đủ) | **0,86** | **0,77** |
| + Tính cách | 0,86 | 0,77 |

---

## 8. Cấu hình hay chỉnh (`config.py`)

| Tham số | Mặc định | Ý nghĩa |
|---|---|---|
| `DEFAULT_WEIGHTS` | couple 0,35 / ngữ nghĩa 0,25 / giá 0,15 / khoảng cách 0,15 / tính cách 0,10 | Trọng số TOPSIS |
| `GROUP_MEAN_WEIGHT` | 0,5 | 1,0 = chỉ lấy trung bình; nhỏ hơn = ưu tiên người kém hài lòng hơn |
| `COUPLE_FOOD_MIN` / `COUPLE_DATE_MIN` | 0,55 / 0,5 | Ngưỡng "vừa ngon vừa hợp hẹn hò" |
| `DATE_WEIGHTS` | không gian 0,30, lãng mạn 0,25, yên tĩnh / view / riêng tư mỗi cái 0,15 | Thành phần date_score |
| `BUDGET_UNSPECIFIED_SCOPE` | `"total"` | "dưới 400k" không nói rõ: hiểu là tổng cho 2 người |
| `OLLAMA_MODEL` | `qwen3:8b` | Model LLM local |
| `EMBED_DEVICE` (biến môi trường) | `auto` | Đặt `cpu` khi GPU đang bận |

---

## 9. Quyền riêng tư

- Dữ liệu tính cách chỉ được lưu khi người dùng **đồng ý rõ ràng**, và có thể **xóa** bất cứ lúc nào (`ProfileStore`).
- Người kia **không thấy** câu trả lời hay điểm tính cách, trừ khi chủ hồ sơ bật chia sẻ. Lời giải thích chỉ nói
  "hợp với cả hai" ở mức chung.
- Nhật ký phản hồi chỉ lưu mã người dùng đã băm.
- Gói này **không kèm** hồ sơ hay phản hồi của ai. Khi triển khai web, cần mã hóa thư mục `data/profiles/`.

---

## 10. Hạn chế đã biết

- **Nhãn của bộ đánh giá do chính LLM chấm** (cùng model dùng gán nhãn), nên các con số có thể lạc quan. Nên kiểm tra
  tay một phần: tạo file `data/eval/judgments_human.csv` (cột qid, restaurant_id, grade 0/1/2); `evaluate.py` sẽ ưu tiên nhãn của người.
- 200 nhãn ABSA trong `data/absa/absa_manual_check.csv` **chưa được người kiểm tra**.
- 42 quán chưa có tọa độ, nên khoảng cách của chúng được tính ở mức trung tính.
- Phần tính cách mới chỉ cải thiện rất nhẹ và cần dữ liệu phản hồi thật để hiệu chỉnh. Bản dịch BFI-10 sang tiếng Việt chưa được kiểm định.
- Bộ luật đọc quận / ngân sách không hiểu phủ định (ví dụ "không phải Quận 10").
- Chưa có điểm từ hình ảnh quán (`image_score`); đã chừa sẵn chỗ trong code.
- Dữ liệu review chủ yếu từ 2016–2024, nên quán có thể đã đổi chất lượng hoặc đóng cửa.

---

## 11. Xử lý sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| `LLM không trích được ... -> dùng luật` | Ollama chưa chạy: mở Ollama hoặc chạy `ollama serve`, hoặc thêm `--no-llm` |
| Chương trình tắt đột ngột (mã `-1073741819`) khi nạp model | Thiếu RAM/VRAM (thường do game hoặc ứng dụng nặng). Đóng bớt ứng dụng, hoặc `set EMBED_DEVICE=cpu` |
| Lần đầu chạy rất lâu | Đang tải model bge-m3 (khoảng 2,3 GB), chỉ một lần |
| `Chưa có index` | Chạy `python stage2_embed.py` |
| Gọi Ollama chậm khoảng 2 giây mỗi lần | Đã xử lý (dùng 127.0.0.1 thay cho localhost). Nếu tự sửa `OLLAMA_URL`, đừng dùng `localhost` |

---

*Nguồn dữ liệu: Foody / ShopeeFood Vietnam (dữ liệu công khai, dùng cho mục đích học tập và nghiên cứu).*
