# Áp template: scaffold + 11 bước có lệnh "xong khi"

Người học hỏi cách áp template lên một hệ thống. Đã thêm template/scaffold.ts (+ scaffold/files/*.tpl): chép lib/ dùng chung, sinh evals/agent/ops có TODO và README 11 bước. Thử trên "helpdesk" giả định trong scratchpad: tsc sạch, 11 test đạt, độ phủ đỏ đúng 3 requirement (danh sách việc), oracle 100%, ai dừng khi thiếu key, run-ops chạy với log mẫu. Bài 16 + reference/apply-template.html.

**Implications**: Người học chưa nêu hệ thống thật nào. Bước có giá trị nhất tiếp theo: hỏi hệ thống thật (làm gì, API, người dùng) rồi chạy scaffold và viết requirements.md cùng họ. Lưu ý khi nối thật: API bằng session người dùng, fixture DB có NOW và canary, ghi turnLog ở server, ADR về dữ liệu.
