# Prompt cache: hiểu được ý "khớp phần đầu", cần sửa ý "dùng lại một phần"

Người học tự suy ra đúng rằng cache chỉ dùng lại được phần đầu khớp với request trước, và một tool mới làm mất cache từ chỗ nó xuất hiện trở đi. Có hai chỗ cần sửa. (1) Thứ tự thật là tools → system prompt → session, và `final_answer` được thêm vào sau mọi tool, nên "từ `search_docs` trở đi" gần như là toàn bộ request. (2) Với GPT-5.6 trở lên, cache chỉ được lưu ở các breakpoint nằm cuối message, không lưu ở giữa khối tools. Vì vậy đổi danh sách tool làm mất cache hoàn toàn, chứ không dùng lại được một phần.

**Evidence**: Trả lời câu hỏi ôn tập về `av-2` có thêm `search_docs` (2026-12-10).

**Implications**: Người học đã sẵn sàng đọc `usage`/`cachedInput` trong transcript như dữ liệu đo được. Ở bài về Eval Run, dùng cách "dự đoán rồi kiểm tra trên transcript" thay vì chỉ giải thích lý thuyết.
