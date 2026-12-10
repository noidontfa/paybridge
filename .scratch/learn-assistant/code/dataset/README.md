# Eval Dataset (Bài 8)

- `coverage.test.ts`: độ phủ yêu cầu của ticket 01 và 05 dưới dạng test vitest. Mỗi yêu cầu có nguồn, số case tối thiểu và một predicate. Chép vào `evals/console-assistant/src/`, rồi chạy `pnpm vitest run src/coverage.test.ts`.
  Chạy ngày 10/12/2026 trên 41 case dev: đỏ, 19 lỗ hổng (seed-2, 9, 13; 8 family < 15; refuse:permission; ORGANIZATION_ADMIN; LIVE; proposal LIVE; acme; multi-turn; UTC; prompt-injection). Typecheck sạch.
- `dimension-counts.mjs`: đếm case theo từng chiều. Chạy từ `evals/console-assistant`: `node <đường dẫn>/dimension-counts.mjs datasets/v1/dev`.
- Một case mẫu `diag-06` (cặp cân bằng của diag-04, ORGANIZATION_ADMIN): đã đạt kiểm tra schema (`dataset.test.ts`, 5 test), rồi hoàn tác.

## Template sinh case (generate-templates.ts)

Copy cả hai file vào `evals/console-assistant/src/`, rồi:

    pnpm exec tsx --tsconfig tsconfig.json src/generate-templates.ts   # ghi .generated-template-cases.yaml
    pnpm exec vitest run src/generate-templates.test.ts

- Hai template: `tpl:status-amount` (lookup, 14 case) và `tpl:other-organization-reference` (refusal, 6 case, bỏ qua SEED-P01 vì Acme cũng có).
- Giá trị mong đợi lấy từ `paymentSpecs()` của seed, không gọi API. Id tính bằng `seedId('payment:<key>')`; khớp citation của lookup-01.
- Kết quả đo ngày 10/12/2026: 3 test đạt (deterministic, không trùng id, cặp EN/VI); test "một template ≤ 50% family" TRƯỢT: status-amount chiếm 70% lookup, other-organization 55% refusal. Đó là bài tập.
- `generated-template-cases.sample.yaml`: output mẫu.
