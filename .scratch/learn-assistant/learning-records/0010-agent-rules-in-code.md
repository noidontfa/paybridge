# Agent: luật trong code của tool, version ghim code, test bằng model giả

Bài 14 dựng `template/04-agent` (version, tool, loop) và agent `ms-1` cho MiniShop: 6 tool, mỗi lỗi của agent giả lập Bài 13 có một chốt trong code (G1 count thật, D1 tool revenue, §4 kiểm tra trạng thái, S1 principal, S2 note bọc untrusted, D2 mốc thời gian tính sẵn). Loop chỉ tính proposal khi tool kiểm tra xong và outcome = proposal. 9 test với MockLanguageModelV4 (miễn phí). Test ghim hash đỏ khi thêm scripted.ts: minh hoạ đúng cơ chế.

**Implications**: ms-1 CHƯA chạy với model thật (cần OPENAI_API_KEY của người học, tốn tiền). Mọi kết luận về chất lượng của ms-1 là giả thuyết cho tới Eval Run thật. Bài 15 (ops): log một dòng JSON mỗi lượt từ chính RunRecord, trace qua AI SDK telemetry, monitor tín hiệu, và đường trace → case (PII, người duyệt, held-out theo root).
