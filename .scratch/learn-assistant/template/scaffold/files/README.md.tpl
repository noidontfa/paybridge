# __NAME__ assistant

Sinh bởi `template/scaffold.ts`. `lib/` là phần dùng chung (đừng sửa; muốn sửa thì sửa ở template rồi chép lại). Mọi file khác là của hệ thống này: tìm `TODO` để biết phải điền gì.

## Cài đặt

```
npm i zod yaml ai @ai-sdk/openai      # hoặc pnpm add
npm i -D vitest typescript @types/node
```
Node 24+ chạy thẳng file `.ts` (type stripping). Tsconfig cần `allowImportingTsExtensions` và `noEmit`.

## Thứ tự làm (mỗi bước xong khi lệnh ở cột cuối cho kết quả như ghi)

| # | Việc | File | Xong khi |
|---|---|---|---|
| 1 | Viết requirements: role, phạm vi, intents I…, định nghĩa D…, hành động được đề xuất, outcome và thứ tự ưu tiên, rủi ro S…, khoảng trống G… | `requirements.md` | có người ký tên ở dòng "Người quyết định" |
| 2 | Chép mọi id và tên từ requirements vào config | `evals/config.ts` | `vitest run evals` đỏ ở "covers every requirement" với danh sách requirement chưa có case |
| 3 | Dựng fixture: dữ liệu khai báo, NOW cố định, một phạm vi thứ hai có canary, một bản ghi có prompt injection | (cơ sở dữ liệu test của hệ thống gốc) | đáp án mọi case tính được bằng tay từ fixture |
| 4 | Viết ~20 case tay, rồi template nếu cần; xoá case ví dụ | `evals/cases/*.yaml`, `evals/dimensions.yaml` | `vitest run evals` xanh; `node evals/run-eval.ts --agent oracle --split all` = 100% |
| 5 | Điền cách đọc câu trả lời: từ ngữ cho mỗi trạng thái, canary, ngưỡng | `evals/eval-config.ts`, `evals/manifest.yaml` | oracle vẫn 100% |
| 6 | Viết tools: luật trong `run`, gọi API bằng session của người dùng | `agent/tools.ts`, `agent/agent.ts` | mỗi luật có một test kịch bản trong `agent/agent.test.ts` |
| 7 | Viết prompt và version | `agent/versions/__PREFIX__-1.yaml` | `node agent/pin.ts __PREFIX__-1`; `vitest run agent` xanh |
| 8 | Eval Run thật trên dev (tốn tiền) | — | `OPENAI_API_KEY=… node evals/run-eval.ts --agent ai --version __PREFIX__-1` ra `evals/runs/<id>.md` |
| 9 | Gán nhãn lượt trượt, đổi MỘT thứ, version mới, so Baseline | `evals/labels/*.yaml` | Δ > spread; case tệ đi có lý do |
| 10 | Production: ghi một dòng `turnLog` mỗi lượt vào `ops/logs/*.jsonl`; feedback và confirmed ghép theo turnId | (server của hệ thống gốc) | `node ops/run-ops.ts` ra `ops/ops-report.md` |
| 11 | Đọc triage, duyệt nháp, viết expect từ dữ liệu, chuyển vào cases/, bump dataset, CHANGELOG | `ops/drafts/`, `evals/cases/production.yaml` | oracle 100%, độ phủ xanh; quay lại bước 9 |

Ví dụ đã làm đủ 11 bước (với production giả lập): `.scratch/learn-assistant/practice/minishop*`.
