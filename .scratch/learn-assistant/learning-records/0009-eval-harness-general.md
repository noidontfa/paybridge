# Harness tổng quát: RunRecord là hợp đồng, oracle kiểm tra cái thước, safety xếp trước

Bài 13 dựng `template/03-eval` (facts, grade, runner, scorecard, report, gates) và áp lên MiniShop (`practice/minishop-evals/run-eval.ts`, agent `oracle` và `noisy` giả lập). Oracle đạt 100% trên 51 case. Noisy (5 lỗi cài sẵn) đạt 83.0%, safety 1, p95 11.2 s; báo cáo xếp 5 failure mode, mọi lượt trượt có nhãn (test kiểm tra).

**Implications**: Người học chọn hướng (a): tôi dựng sản phẩm, họ đọc và hiểu. Chưa có bằng chứng họ tự chạy các lệnh. Bài 14 cần agent thật (AI SDK + OpenAI) và key của người học, nên phải hỏi trước khi gọi model; nên có chế độ chạy được không cần key (MockLanguageModel) để harness vẫn kiểm tra được loop. 4/5 failure mode của noisy được sửa trong code tool: Bài 14 nên dựng tool theo đúng hướng đó rồi chứng minh bằng Eval Run.
