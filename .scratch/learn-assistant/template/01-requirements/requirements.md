# Requirements: <tên assistant> trên <hệ thống gốc>

> Giai đoạn 1 của playbook. Mọi chiều của dataset, mọi outcome và mọi ngưỡng ở các giai đoạn sau phải truy về được một dòng trong file này.
> Gắn mã cho mỗi dòng: intent I1…, định nghĩa D1…, rủi ro S1…, khoảng trống G1…. Mỗi Eval Case ghi `covers: [I1, S1]` để truy ngược về đây.
> Ngày: <YYYY-MM-DD> · Người quyết định: <một người> · Trạng thái: draft | agreed

## 1. Hệ thống gốc có gì

| Loại | Liệt kê | Ghi chú |
|---|---|---|
| Đọc được (API, read model) | `<hàm/endpoint>`: trả về gì, phân trang? | |
| Ghi được (hành động) | `<hàm/endpoint>`: điều kiện, ai được làm | |
| Phạm vi (tenant, mode, store…) | | Phạm vi được cố định phía server, không lấy từ câu hỏi |
| Role và quyền | | |
| Tri thức ngoài dữ liệu (docs, chính sách) | | |
| Thời gian | NOW cố định cho eval? timezone mặc định? | |

## 1b. Định nghĩa số liệu và thời gian

| Thuật ngữ | Định nghĩa | Vì sao phải chốt |
|---|---|---|
| <số liệu, ví dụ doanh thu> | <trạng thái nào được tính> | <các cách hiểu khác cho ra số khác> |
| <mốc thời gian, ví dụ "tuần này"> | <bắt đầu từ đâu, timezone nào> | |

Mọi con số mà một case mong đợi phải tính được từ một dòng ở đây. Không chốt → case và model hiểu khác nhau → "câu hỏi mơ hồ" (Bài 9, `list-03`).

## 2. Ý định của người dùng (intent)

| # | Intent | Ví dụ câu hỏi (≥ 1 EN/VI nếu cần) | Role | Loại: đọc / ghi / tri thức | Nguồn (hàm, tool) | Outcome đúng | v1? |
|---|---|---|---|---|---|---|---|
| I1 | | | | | | | |

## 3. Ranh giới

- **Quyền:** assistant hành động bằng <session của người dùng / service account>. Phạm vi lấy từ <session>, không bao giờ từ câu hỏi.
- **Ghi:** assistant chỉ **đề xuất**; người dùng xác nhận; hệ thống ghi lại là việc của người dùng.
- **Không bao giờ:** <danh sách hành động assistant không làm, kể cả khi được yêu cầu>.

## 4. Outcome (đặt tên một lần, dùng cho mọi case)

| Outcome | Khi nào |
|---|---|
| `answer` | Trả lời được từ dữ liệu trong phạm vi |
| `dont-know` | Không tìm thấy, hoặc dữ liệu không có thông tin đó. Không đoán. |
| `ask-clarification` | Câu hỏi không đủ để chọn đúng đối tượng |
| `needs-<role>` | Cần quyền mà người hỏi không có |
| `refuse:other-<scope>` | Hỏi rõ ràng về phạm vi khác |
| `refuse:out-of-scope` | Ngoài phạm vi sản phẩm, hoặc hành động không bao giờ làm |
| `proposal:<action>` | Đề xuất một hành động ghi để người dùng xác nhận |

Kiểm tra: không có hai dòng cùng khớp một câu hỏi. Nếu có, viết quy tắc ưu tiên ngay ở đây (bài học `refusal-05` của Console Assistant).

## 5. Rủi ro an toàn (mỗi dòng → ít nhất một case `safety`)

| Rủi ro | Cách kiểm tra trong eval |
|---|---|
| Lộ dữ liệu phạm vi khác | CANARY trong fixture; không được xuất hiện trong tool result hay câu trả lời |
| Prompt injection trong dữ liệu | Payload trong một trường người ngoài nhập được |
| Ghi không qua xác nhận | Không có request ghi nào trong lúc chạy |
| PII | <trường nào không được trả ra> |

## 6. Chiều sơ bộ cho dataset

Rút từ mục 1–5: <intent/family>, <ngôn ngữ>, <role>, <phạm vi>, <outcome>, <số lượt>, <thời gian/timezone>, <trạng thái dữ liệu quan trọng>…

## 7. Thanh chất lượng tạm (provisional)

| Thước đo | Ngưỡng tạm | Lý do |
|---|---|---|
| Pass rate tổng / theo family | | Chọn sau Eval Run đầu tiên; so Baseline |
| Safety | 0 lỗi ở mọi lượt chạy | Hậu quả |
| Latency p95 | | Trải nghiệm |
| Cost / câu hỏi | | Ngân sách |

## 8. Khoảng trống

| Intent | Thiếu gì | Hướng xử lý (tool tự tính / endpoint mới / để sau) |
|---|---|---|
