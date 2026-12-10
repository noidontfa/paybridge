# Đổi mục tiêu: từ "làm chủ Console Assistant" sang quy trình tổng quát

Sau 10 bài, người học mô tả một quy trình tổng quát họ muốn nắm: từ hệ thống gốc xác định yêu cầu → dataset (chiều, dữ liệu mẫu, tăng sinh, format, changelog) → độ đo, Eval Run, report, ngưỡng → xây agent và tối ưu → đóng gói version, trace, log, monitor → production về dataset → lặp. Họ xác nhận đổi mission (10/12/2026), chọn thực hành trên một hệ thống giả lập nhỏ, và muốn cả playbook + chuỗi bài lẫn một template repo.

**Implications**: Console Assistant giờ là ví dụ mẫu; mỗi bài mới dạy một giai đoạn ở dạng tổng quát, làm bài tập trên MiniShop (`practice/minishop`), và thêm phần tương ứng vào `template/`. Thứ tự dự kiến: Bài 11 yêu cầu, 12 dataset, 13 độ đo + Eval Run + ngưỡng, 14 agent + tối ưu, 15 đóng gói + vận hành + production → dataset. Đây là lần chuyển giao (transfer) đầu tiên: nên kiểm tra người học tự làm được bao nhiêu trên MiniShop trước khi xem lời giải.
