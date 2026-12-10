# Assistant kit: template cho một assistant xây trên hệ thống có sẵn

Bắt đầu một hệ thống mới bằng scaffold (không chép tay):

```
node template/scaffold.ts --name helpdesk --prefix hd --out ../helpdesk-assistant
```

Nó chép phần dùng chung vào `lib/` và sinh các file của hệ thống (evals/, agent/, ops/) có `TODO`; `README.md` sinh ra liệt kê 11 bước theo thứ tự, mỗi bước có lệnh kiểm tra "xong khi". Hướng dẫn: `../lessons/0016-ap-template-len-he-thong.html`, tra cứu: `../reference/apply-template.html`.

Sau đó đi qua 6 giai đoạn theo thứ tự. Mỗi giai đoạn có **đầu ra là file**; giai đoạn sau chỉ đọc file của giai đoạn trước. Playbook đầy đủ: `../reference/playbook.html`.

| # | Giai đoạn | Thư mục | Đầu ra | Bài | Trạng thái template |
|---|---|---|---|---|---|
| 1 | Yêu cầu | `01-requirements/` | `requirements.md` | 11 | xong |
| 2 | Dataset | `02-dataset/` | dimensions, schema, cases, manifest, CHANGELOG, coverage test | 12 | xong (ví dụ: `../practice/minishop-evals`) |
| 3 | Độ đo, Eval Run, ngưỡng | `03-eval/` | facts, grade, runner, scorecard, report, gates | 13 | xong (ví dụ: `../practice/minishop-evals/run-eval.ts`) |
| 4 | Agent và tối ưu | `04-agent/` | tools, loop, prompt, version.yaml | 14 | xong (ví dụ: `../practice/minishop-agent`) |
| 5 | Đóng gói và vận hành | `05-ops/` | version pin, log line, trace, monitor, rollout | 15 | xong (ví dụ: `../practice/minishop-ops`) |
| 6 | Production → dataset | `06-feedback/` | quy trình trace → case, gỡ PII, duyệt | 15 | xong (ví dụ: `../practice/minishop-ops`) |

Ví dụ đã làm xong: Console Assistant của PayBridge (`packages/console-assistant`, `evals/console-assistant`). Hệ thống thực hành: `../practice/minishop`.

Nguyên tắc chung:
- Người duyệt cái gì vào dataset và cái gì được ship. Agent không tự sửa mình.
- Viết case trước code (eval-driven development).
- Mọi thay đổi có tên (version bất biến) và có dòng CHANGELOG.
- Thêm khả năng = thêm file (tool, case, version). Phải sửa khung → một hợp đồng còn thiếu.
