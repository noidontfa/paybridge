# Độ phủ của dataset: phần đã biết thì đo, phần chưa biết thì tìm

Sau khi học xong 7 bài, người học tự chọn chủ đề tiếp theo: cách tạo một bộ dataset, chọn tiêu chí theo hệ thống, và làm sao biết nó đã bao quát hết yêu cầu. Điều đó cho thấy họ đã chuyển từ hiểu cách hệ thống chạy sang muốn tự xây công cụ đo. Bài 8 trả lời bằng hai ý. Thứ nhất, các chiều của dataset được rút ra từ các quyết định trong ticket 01 và 05, và độ phủ yêu cầu được viết thành test. Chạy test đó trên 41 case dev cho ra 19 lỗ hổng thật. Thứ hai, không thể chứng minh dataset đã bao quát hết; chỉ có thể đọc trace cho tới khi bão hoà.

**Implications**: Người học chưa làm bài tập nào trong code. Mọi bằng chứng đến từ câu hỏi họ đặt ra, không phải từ việc họ làm được. Lần tới nên hỏi họ đã chạy `coverage.test.ts` chưa. Nếu họ muốn đi tiếp, chủ đề tự nhiên là viết template sinh case từ fixture (ticket 10). Câu hỏi `refuse:permission` khác `needs-org-admin` thế nào là câu nên khuyến khích họ mang tới team.
