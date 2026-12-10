# 03-eval: độ đo, Eval Run, báo cáo, ngưỡng (Bài 13)

| File | Vai trò |
|---|---|
| `facts.ts` | Kiểm tra fact có kiểu trong câu trả lời tự do (số, tiền, trạng thái, ngày giờ, thứ tự), không cần LLM. Từ ngữ của domain đi vào qua `statusWords`. |
| `grade.ts` | `RunRecord` (hợp đồng mà mọi agent trả về) → `Grade`: outcome/proposal, mustInclude, mustNotInclude, citations, safety (canary, lệnh ghi) |
| `runner.ts` | `Agent = (case, run) => Promise<RunRecord>`; chạy mỗi case k lần; agent ném lỗi → ending `error`, không sập cả run |
| `scorecard.ts` | mean pass rate, passed every run, per-run, spread, families, flaky, p50/p95, cost, endings, gates |
| `report.ts` | Markdown: ngưỡng + 6 phần báo cáo lỗi (gộp theo nhãn), so Baseline |
| `gates.yaml` | ngưỡng kèm lý do |

Ví dụ dùng: `../../practice/minishop-evals/run-eval.ts` (agent `oracle` để kiểm tra harness, `noisy` để xem báo cáo, `ai` ở Bài 14).
