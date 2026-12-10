# 05-ops: log, monitor, cảnh báo (Bài 15)

| File | Vai trò |
|---|---|
| `redact.ts` | Gỡ email, số điện thoại, số dài trước khi lưu. Tên người trong câu tự do vẫn lọt: lưu ngắn hạn + người duyệt |
| `log.ts` | `turnLog(meta, RunRecord)` → một dòng JSON mỗi lượt: version, codeHash, user đã hash, câu hỏi/trả lời đã gỡ PII, ending, outcome, proposal, tools, toolErrors, latency, cost, citations, `flags`, feedback, confirmed |
| `monitor.ts` | `daily()` → tín hiệu mỗi ngày; `alerts()` so với ngưỡng tuyệt đối hoặc bội số của tuần nền |
| `alerts.yaml` | luật cảnh báo kèm lý do và loại (quality / operations / users) |

`groundingFlags` là phần “eval không cần đáp án” chạy được trên production: citation phải có trong tool result, không có lệnh ghi, ending phải là final_answer.
Bậc 1 (trace với công cụ dựng sẵn) cần `@ai-sdk/otel`: xem `reference/production-observability.html`.
