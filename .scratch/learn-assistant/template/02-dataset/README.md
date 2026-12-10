# 02-dataset: Eval Dataset (Bài 12)

Đầu vào: `../01-requirements/requirements.md` (mã I*, D*, S*, G*; outcome; role; phạm vi).

| File | Copy rồi sửa? | Vai trò |
|---|---|---|
| `schema.ts` | dùng nguyên | `caseSchema(config)`: format một case; `fact` có kiểu; `covers` bắt buộc |
| `load.ts` | dùng nguyên | đọc mọi `*.yaml` trong một thư mục, validate, id không trùng |
| `coverage.ts` | dùng nguyên | `Requirement` (id, source, min, test) → `coverageGaps`, `shareGap` |
| `split.ts` | dùng nguyên | `sideOf(case)`: dev/held-out theo hash của root, ổn định, không cần lưu danh sách |
| `dimensions.yaml` | điền | các chiều, giá trị, nguồn, cặp chiều cần phủ chéo |
| `manifest.yaml` | điền | phiên bản dataset, phiên bản fixture, NOW, timezone, cách chia |
| `CHANGELOG.md` | điền | mỗi thay đổi một dòng + người duyệt thứ hai |

Trong dự án của bạn, tạo thêm (xem ví dụ `../../practice/minishop-evals/`):
- `config.ts`: gọi `caseSchema` với giá trị lấy từ requirements.
- `cases/hand.yaml`: case viết tay (khó, an toàn, multi-turn, định nghĩa).
- `generate.ts` → `cases/generated.yaml`: template trên dữ liệu khai báo (commit file sinh ra).
- `dataset.test.ts`: (1) generated.yaml khớp generate.ts, (2) id trong case có trong fixture và đúng phạm vi, (3) độ phủ không có lỗ hổng, (4) in tỉ lệ dev/held-out theo family.

Quy tắc: thay đổi fixture hoặc held-out = dataset version mới (sửa `manifest.yaml`); thêm case dev = một dòng CHANGELOG.
