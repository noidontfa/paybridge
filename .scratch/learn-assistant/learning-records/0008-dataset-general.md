# Dataset tổng quát: covers bắt buộc, outcome tính từ dữ liệu, chia theo hash của root

Bài 12 đưa giai đoạn dataset thành template (`template/02-dataset`: schema, load, coverage, split) và áp dụng lên MiniShop (`practice/minishop-evals`: 16 case viết tay + 22 case template, test độ phủ đang báo 7 lỗ hổng làm bài tập). Điểm mới so với Console Assistant: `covers` bắt buộc để mỗi case truy về requirements; generator tính cả outcome từ dữ liệu (tpl:cancel); chia dev/held-out bằng hash của root, và với 38 case thì lệch (refund/aggregation/audit 0 held-out), cách sửa là thêm root.

**Implications**: Người học đã nhờ giải Bài 11 thay vì tự làm. Bài 12 có bài tập lấp 7 lỗ hổng: hỏi kết quả trước khi sang Bài 13. Bài 13 (độ đo, Eval Run, ngưỡng) cần một grader tổng quát và một runner chạy được bằng stub không gọi model, rồi bằng model thật nếu người học có key.
