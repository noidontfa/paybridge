# inputs/: những gì về __NAME__ mà chỉ bạn có

Bỏ file vào đây trước khi nhờ Claude làm bước 1. Thiếu mục nào, Claude sẽ hỏi lại thay vì đoán.

| # | Cần | Dạng | Dùng ở |
|---|---|---|---|
| 1 | Hệ thống làm gì, ai dùng (role), dữ liệu chia theo gì (cửa hàng, tổ chức, tenant…) | vài dòng trong `system.md` | requirements §1 |
| 2 | API có sẵn: endpoint, input, output, quyền | OpenAPI/Swagger, hoặc đường dẫn tới code route | tools, requirements §2–3 |
| 3 | Mô hình dữ liệu và trạng thái | schema DB / Prisma / ERD, danh sách status | fixture, `statusWords` |
| 4 | Câu hỏi thật người dùng sẽ hỏi (20–50, càng thật càng tốt) | `questions.md`, mỗi dòng một câu, ghi role | intents, case đầu tiên |
| 5 | Hành động assistant được ĐỀ XUẤT (người dùng xác nhận) và hành động không bao giờ được làm | `system.md` | requirements §3–4 |
| 6 | Định nghĩa số liệu nội bộ ("doanh thu", "tuần này", "đơn lỗi"…) | `system.md` | requirements §1b |
| 7 | Ràng buộc: provider được dùng, dữ liệu được gửi đi đâu, ngân sách, latency chấp nhận | `system.md` | version, gates, ADR |
| 8 | Seed / dữ liệu test có sẵn và cách chạy hệ thống local | lệnh hoặc script | fixture, `fixtureApi` |

Không bỏ vào đây: secret, token, dữ liệu khách hàng thật. Câu hỏi lấy từ log thật phải gỡ tên, email, số điện thoại trước.
