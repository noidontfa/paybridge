# 04-agent: dựng agent, gắn phiên bản, tối ưu bằng Eval Run (Bài 14)

| File | Vai trò |
|---|---|
| `version.ts` | Assistant Version: model, tools, limits (timeout, retry, số lần gọi), system prompt, `change` (vì sao version này tồn tại), `code.hash` |
| `tool.ts` | `defineTool`: name, description, input (model đọc) + `run` (code; luật nằm ở đây). `proposal` chỉ do tool propose_* đặt, sau khi kiểm tra trong code |
| `loop.ts` | `runTurn` → `RunRecord` của 03-eval: cùng một hàm cho production và Eval Run. `final_answer` không có execute nên kết thúc lượt |
| `node_modules/@ai-sdk/openai` | symlink tới bản có sẵn trong repo (không cài thêm) |

Quy trình tối ưu: Eval Run → báo cáo lỗi có nhãn → đổi MỘT thứ (tool, prompt, model, limits) → version mới (`change` ghi mode nhắm tới) → Eval Run trên dev → so Baseline (Δ > spread, case tệ đi có lý do) → held-out một lần trước release.

Ví dụ: `../../practice/minishop-agent/` (tools.ts, agent.ts, versions/ms-1.yaml, agent.test.ts với model giả theo kịch bản).
