# Mission: Nắm một quy trình tổng quát để xây assistant cho bất kỳ hệ thống gốc nào

## Why
Tôi muốn tự xây được một AI assistant cho một hệ thống có sẵn (không chỉ Console Assistant của PayBridge): từ việc xác định assistant được trả lời và làm gì, tới dataset, độ đo và ngưỡng, agent, đóng gói theo phiên bản, trace và monitor, rồi đưa dữ liệu production quay về dataset để assistant tốt lên liên tục. Console Assistant (10 bài đầu) là ví dụ mẫu đã làm xong; MiniShop (`practice/minishop`) là hệ thống thứ hai để tự áp dụng quy trình.

## Success looks like
- Với một hệ thống gốc mới, viết được `requirements.md`: assistant trả lời gì, làm gì (đề xuất + xác nhận), từ chối gì, theo role và phạm vi nào.
- Thiết kế được dataset: các chiều, format case, nguồn và cách tăng sinh dữ liệu, chia dev/held-out, CHANGELOG, test độ phủ.
- Xây được độ đo, chạy được một Eval Run, sinh báo cáo lỗi và đặt ngưỡng chấp nhận có lý do.
- Xây được agent (loop, tool, prompt), tối ưu nó theo báo cáo lỗi, đóng gói thành version bất biến.
- Gắn được log và trace, biết cần monitor gì, và biến trace production thành case mới.
- Có một template (`template/`) copy được sang dự án mới.

## Constraints
- Mỗi bài 20–30 phút, có bài tập trên MiniShop và đối chiếu với Console Assistant.
- Câu hỏi và lời giảng bằng tiếng Việt, thuật ngữ giữ tiếng Anh.
- Gọi model thật tốn tiền và cần key của người học; phần còn lại chạy không cần model.

## Out of scope
- Lý thuyết huấn luyện model (fine-tuning, transformer).
- Các framework agent khác ngoài Vercel AI SDK.
