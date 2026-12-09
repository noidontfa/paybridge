# Console Assistant: seed questions for v1

Accepted in [01: Destination and scope of v1](issues/01-destination-and-scope.md). Used for manual testing and as the seed of the dataset ([05](issues/05-dataset-design.md)). Ask each in English and in Vietnamese; domain terms stay in their glossary form.

Gap notes come from [02: Inventory of read surfaces](issues/02-tool-inventory.md): a gap means a tool has to be built, not that the question is dropped.

| # | Family | English | Tiếng Việt | Gap today |
|---|--------|---------|------------|-----------|
| 1 | Lookup | What happened to the Payment with Upstream Reference ORD-1042? | Payment có Upstream Reference ORD-1042 bị sao vậy? | |
| 2 | Lookup | Show me the PaymentTransactions for Customer Reference cus_88. | Cho xem các PaymentTransaction của Customer Reference cus_88. | Customer Reference not returned or searchable |
| 3 | Lookup | Why is Review X open, and since when? | Vì sao Review X đang mở, mở từ lúc nào? | |
| 4 | Lookup | Was the Webhook for Payment Y delivered? What did the endpoint respond? | Webhook của Payment Y đã gửi tới chưa? Endpoint trả về gì? | |
| 5 | List | Which Reviews are open right now, oldest first? | Những Review nào đang mở, cũ nhất trước? | |
| 6 | List | Which Webhook deliveries failed in the last 24 hours? | Webhook delivery nào thất bại trong 24 giờ qua? | No date filter on deliveries |
| 7 | List | Show Payments that expired today. | Cho xem các Payment hết hạn hôm nay. | |
| 8 | Aggregation | How many Payments succeeded this week, and for what total Amount, per PaymentGateway? | Tuần này có bao nhiêu Payment thành công, tổng Amount bao nhiêu, theo từng PaymentGateway? | No arbitrary-range aggregates |
| 9 | Aggregation | What's the decline rate per PaymentGateway over the last 7 days? | Tỉ lệ bị từ chối của từng PaymentGateway trong 7 ngày qua? | No arbitrary-range aggregates |
| 10 | Aggregation | Which Pricing Plan sold the most this month? | Pricing Plan nào bán chạy nhất tháng này? | No arbitrary-range aggregates |
| 11 | Diagnosis | Why was the Customer charged but the Payment still shows pending? | Vì sao khách đã bị trừ tiền mà Payment vẫn pending? | |
| 12 | Diagnosis | Why didn't our system get notified about Payment Z? | Vì sao hệ thống của chúng tôi không nhận được thông báo cho Payment Z? | Webhook Endpoints need Organization Admin |
| 13 | Diagnosis | Is gateway X having problems right now? | Gateway X hiện có đang gặp sự cố không? | |
| 14 | Audit | Who resolved Review X and what note did they leave? | Ai đã resolve Review X, để lại ghi chú gì? | |
| 15 | Audit | What changed on Pricing Plan Pro last week, and who changed it? | Tuần trước Pricing Plan Pro bị thay đổi gì, ai thay đổi? | Config changes not audited |
| 16 | Docs | How do I verify a Webhook signature? | Làm sao để xác thực chữ ký Webhook? | No docs search |
| 17 | Docs | What does "amount mismatch" mean for a Review? | "Amount mismatch" trong Review nghĩa là gì? | No docs search |
