# Độ ổn định (Bài 6)

- `latency-by-calls.mjs`: đọc transcript của một Eval Run, in p50/p95, latency theo số lần gọi model, lỗi tool, các loại `ending`.
  `node .scratch/learn-assistant/code/stability/latency-by-calls.mjs evals/console-assistant/runs/transcripts/<run>`
- `turn-timeout.diff`: thêm `turnTimeoutMs`, `stepTimeoutMs`, `maxRetries` (tuỳ chọn) vào `context` của Assistant Version và truyền vào `generateText`.
- `timeout.test.ts`: model giả treo vô hạn; turn phải kết thúc `error` với lỗi timeout trong dưới 1 giây.

Đã kiểm tra 10/12/2026: 6 test đạt, typecheck sạch, rồi hoàn tác khỏi repo.
