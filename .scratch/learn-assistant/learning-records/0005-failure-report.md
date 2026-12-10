# Báo cáo lỗi: gộp theo nguyên nhân, không theo check

Người học hỏi cách viết báo cáo sau một Eval Run để biết cần cải thiện ở đâu, câu nào sai và vì sao. Bài 9 dạy error analysis (open coding → axial coding → đếm) và một báo cáo sáu phần sinh từ Eval Run cộng file nhãn của người. Phân tích thật trên av-1: 37 lượt mất chia thành 5 failure mode; 26 lượt (70%) là thiếu khả năng; 4 lượt là lỗi case/grader, không phải lỗi model; `refusal-05` lộ ra system prompt có hai quy tắc outcome chồng nhau.

**Implications**: Đây là lần đầu người học được giao một bài phải tự đọc transcript (bước 3 của Bài 9). Lần tới hỏi họ đã viết ghi chú cho `audit-05` chưa, và đã thêm cột ngôn ngữ chưa. Hai phát hiện nên khuyến khích mang tới team: quy tắc chồng nhau trong prompt (refusal-05, refusal-02) và nghĩa của "failed" trong list-03. Bài ôn tổng hợp nên có câu phân biệt "check trượt" với "nguyên nhân".
