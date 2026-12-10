# Notes

- Viết bằng tiếng Việt, thuật ngữ domain giữ tiếng Anh, theo đúng `GLOSSARY.md` của repo (Console Assistant, không gọi là "agent"/"bot" khi nói về sản phẩm).
- Bài học 20–30 phút, có bài tập đọc code thật.
- Người học muốn cả 4 hướng: tự code, review/quyết định kiến trúc, vận hành, hiểu agent nói chung.
- Các câu hỏi ban đầu cần trả lời dần qua các bài: thành phần → mở rộng (tool mới) → RAG → image generation → eval → độ ổn định.
- Lộ trình dự kiến:
  1. Một turn: LLM + tools + loop (0001)
  2. Tool là gì: viết một tool mới, Assistant Version mới
  3. Eval Run: đọc scorecard, grader, Baseline
  4. RAG như một tool (`search_docs`), đo bằng family `docs`
  5. Tìm theo ngữ nghĩa: embeddings, chọn embedding model, bộ eval tìm kiếm (do người học yêu cầu, 2026-12-10)
  6. Độ ổn định: lặp lại nhiều lần, flaky, p95, cost, trace trên production
  7. Image generation và Proposed Change: ranh giới ADR 0019
- Shell mặc định có Node 20; repo cần Node 26 (`nvm use 26`, có sẵn v26.3.1). Đã ghi vào Bài 2.
- Bài 2 dùng nhánh nháp `learn/list-audit-log`, vì `av-2` thật đã được ticket 11 dành cho việc sửa latency. Lời giải trong bài đã chạy thử: 7 test đạt, typecheck sạch, code hash mới là `sha256:ba49c9606cea67c8`, sau đó đã hoàn tác.
- 2026-12-10: Bắt đầu Bài 3 mà chưa thấy nhánh `learn/list-audit-log`, nên có thể người học chưa làm phần thực hành của Bài 2. Lần sau nên hỏi.
- Phát hiện khi soạn Bài 3, có thể đưa thành việc thật nếu người học muốn: `list-04` run 1 trả lời đúng mà vẫn trượt vì `mustNotInclude` quá chặt; citation của `agg-02` có UUID bị ghép sai, nên kiểm tra bằng code trong `runTurn`; `costUsd` bỏ qua `cacheWriteTokens`.
- Bài 4 (2026-12-10): lời giải `search_docs` (BM25) đã chạy thử trong repo rồi hoàn tác: 8 test đạt, typecheck sạch. Ảnh chụp docs nằm ở `assets/data/paybridge-docs-sections.js` (69 section); chụp lại nếu docs đổi. Người học vẫn chưa trả lời bài tập Case D và bài tập "chọn con số đo cho tính năng sinh ảnh"; phần khởi động của Bài 4 thay cho Case D.
- Bài 5: mức nền BM25 trên 16 case là recall@3 31%. Nhánh embeddings chưa chạy (cần key của người học). Lần sau nên hỏi người học đã có bảng kết quả chưa.
- Bài 6 (độ ổn định): mức nền latency ≈ 9.3 s × số lần gọi model; timeout đã có lời giải trong code/stability (trường tuỳ chọn). Tuần production trong bài là giả lập. Bài 7: image generation, bắt đầu từ bài tập chọn con số đo cho tính năng sinh ảnh (người học chưa trả lời).
- Bài 7 (image generation): đã đi hết lộ trình ban đầu. Code mẫu nằm ở code/image (3 test với mock). Bài tập chọn con số cho tính năng sinh ảnh được đưa vào phần khởi động dưới dạng quiz. Lần /teach tiếp theo: bài ôn tập tổng hợp, trộn cả 7 bài; hỏi người học muốn đi sâu vào phần nào.
- Bài 8 (Eval Dataset): do người học yêu cầu sau khi hết lộ trình. Có component mới assets/coverage-matrix.js và ảnh chụp dataset assets/data/eval-cases-v1-dev.js (41 case). Ảnh chụp này cần được xuất lại khi dataset đổi (script export nằm trong scratchpad; cách xuất: đọc yaml rồi ghi window.EVAL_CASES).

## 2026-12-10: hỏi "chọn độ đo cho dataset và ngưỡng"
- Trả lời trong chat; thêm mục "Độ đo và ngưỡng" vào reference/eval-dataset.html (bảng sai số theo n: 15 → ±23, 41 → ±14, 180 → ±6.7 điểm ở p=70%).
- Đây là lần thứ 3 người học hỏi "con số / ngưỡng từ đâu ra" → bài ôn tổng hợp nên có câu tính sai số và câu phân biệt đo dataset vs đo hệ thống.

## 2026-12-10: hỏi "viết template sinh case từ fixture"
- Viết code/dataset/generate-templates.ts (+ test, + output mẫu). 20 case, schema hợp lệ, typecheck sạch; test tỉ trọng ≤ 50% family trượt (70% lookup) — dùng làm bài tập.
- Thêm mục "Template sinh case từ fixture" vào reference/eval-dataset.html.
- Ứng viên bài 9: hoàn thiện ticket 10 bằng template (sửa tỉ trọng, thêm template diagnosis/list, kiểm tra giá trị bằng check.ts).

## 2026-12-10: Bài 9 (báo cáo lỗi sau Eval Run)
- lessons/0009-bao-cao-loi-eval-run.html; reference/failure-report.html; assets/label-board.js (component mới: gán nhãn case → bảng xếp hạng); code/report/.
- Error analysis av-1: 5 mode, 37/37 lượt có nhãn. Phát hiện mới: prompt av-1 có quy tắc outcome chồng nhau (refusal-05, refusal-02); list-03 mơ hồ chữ "failed".

## 2026-12-10: Bài 10 (tổng kết: pipeline mở rộng liên tục)
- lessons/0010-pipeline-mo-rong-lien-tuc.html; reference/pipeline.html (trang tổng hợp cả khoá, link mọi bài và trang tra cứu); assets/sequence.js (component mới: xếp thứ tự bước, phản hồi ngay).
- Khởi động là quiz trộn câu của Bài 1, 4, 6, 9 (interleaving).
- Đề xuất tiếp: bài ôn trộn sau vài ngày; hoặc cùng viết ticket "log JSON mỗi turn" để khép bước 9.

## 2026-12-10: đổi mission sang quy trình tổng quát (người học xác nhận)
- Lựa chọn: thực hành trên hệ thống giả lập (MiniShop, `practice/minishop`, do tôi dựng; 4 test đạt); muốn cả playbook + chuỗi bài VÀ template repo (`template/`).
- `practice/node_modules` là symlink tới `evals/console-assistant/node_modules` (zod, yaml, vitest, ai). Không cài gì mới.
- Lộ trình phần 2: Bài 11 yêu cầu (xong) → 12 dataset → 13 độ đo/Eval Run/ngưỡng → 14 agent/tối ưu → 15 vận hành + production → dataset. Mỗi bài hoàn thiện một thư mục của `template/` và làm trên MiniShop.
- Bài 11: label-board giờ dùng được không cần `lost` (đếm số case). Lời giải: `practice/solutions/requirements.minishop.md`.
- Lần tới: hỏi người học đã viết `practice/requirements.minishop.md` chưa; Bài 12 nên dùng file của họ (nếu có) làm đầu vào.

## 2026-12-10: người học nhờ giải MiniShop (Bài 11)
- Đã viết `practice/requirements.minishop.md` (bản giải cùng Claude) và giảng lại cách làm. Người học chưa tự làm: lần tới dùng câu hỏi kiểm tra trước khi sang Bài 12.
- Phát hiện khi giải: "doanh thu tuần này" ra 750.000 / 990.000 / 2.890.000 VND tuỳ định nghĩa → thêm mục 1b "Định nghĩa số liệu và thời gian" vào template, lời giải và bước 5 của Bài 11.
- Ghi chú cho Bài 12: fixture MiniShop chỉ có 8 đơn Hà Nội, nên giới hạn 20 đơn của listOrders chưa bao giờ bị chạm; cần thêm đơn để có case kiểm tra khoảng trống I3.
- Thêm `practice/package.json` (type: module) để Node khỏi cảnh báo.

## 2026-12-10: Bài 12 (dataset tổng quát)
- template/02-dataset xong (schema/load/coverage/split + test, dimensions/manifest/CHANGELOG mẫu). practice/minishop-evals: config, dimensions, 16 hand + 22 generated, dataset.test.ts (coverage đỏ 7 lỗ hổng = bài tập), lời giải practice/solutions/cases-extra.minishop.yaml (7 case → xanh, đã kiểm tra).
- data.ts thêm 15 đơn tháng 5 (Hà Nội 23 đơn) cho G1; số liệu tuần này/7 ngày không đổi.
- Workspace: node_modules symlink + tsconfig.json + vitest.config.ts (chỉ template/ và practice/) + package.json ở gốc learn-assistant.
- assets/data/minishop-cases-v1.js: snapshot 38 case cho coverage-matrix.

## 2026-12-10: người học nhờ làm bài tập Bài 12
- Đã làm: cases/extra.yaml (7 case lời giải), tpl:cancel thêm EN (+6), CHANGELOG. 51 case, 12/12 test xanh, typecheck sạch.
- Lần thứ hai liên tiếp người học giao bài tập cho tôi làm (Bài 11, 12). Chưa có bằng chứng tự làm. Trước Bài 13: hỏi 2–3 câu kiểm tra; cân nhắc hỏi họ muốn học để tự làm hay chủ yếu cần sản phẩm (template + MiniShop hoàn chỉnh) để định lại cách dạy.
- Snapshot assets/data/minishop-cases-v1.js vẫn là 38 case (khớp nội dung Bài 12).

## 2026-12-10: người học chọn hướng (a) "tập trung sản phẩm"
- Từ Bài 13: tôi dựng hoàn chỉnh template + MiniShop cho giai đoạn 3–6 và giải thích cách từng phần hoạt động. Bài học dạng giải thích + quiz ngắn; bài tập là tuỳ chọn, không bắt buộc.

## 2026-12-10: Bài 13 (giai đoạn 3)
- template/03-eval xong + eval.test.ts (3 test). MiniShop: eval-config.ts (statusWords, canary, gates), agents/oracle.ts, agents/noisy.ts (GIẢ LẬP, 5 lỗi cài sẵn), labels/noisy-demo.yaml, run-eval.ts, harness.test.ts. runs/ có 2 run mẫu.
- Toàn workspace: 17/17 test xanh, typecheck sạch.

## 2026-12-10: Bài 14 (giai đoạn 4)
- template/04-agent: version.ts (codeHash nhiều thư mục), tool.ts, loop.ts, README; node_modules/@ai-sdk/openai là symlink tới bản trong pnpm store của repo (không cài thêm).
- practice/minishop-agent: tools.ts, agent.ts, scripted.ts, versions/ms-1.yaml (hash sha256:c257bb07988f3f72), agent.test.ts (9 test). run-eval.ts thêm --agent ai (chặn khi thiếu key / sai hash).
- 27/27 test xanh, typecheck sạch. Chưa gọi model thật.

## 2026-12-10: Bài 15 (giai đoạn 5–6)
- template/05-ops + 06-feedback; practice/minishop-ops (simulate-week.ts GIẢ LẬP, run-ops.ts, ops.test.ts, ops-report.md, drafts/). Dataset → minishop-v2: cases/production.yaml (aggregation-04..06), D3 trong requirements và config. Template README: cả 6 giai đoạn "xong".
- 34/34 test, typecheck sạch. Lệnh heredoc dài từng bị safety check chặn: dùng Write cho file dài.

## 2026-12-10: Bài 16 (áp template)

- template/scaffold.ts + template/scaffold/files/**.tpl (không bị typecheck vì đuôi .tpl). Demo sinh ở scratchpad, không nằm trong workspace.
