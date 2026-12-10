# 06-feedback: production → dataset (Bài 15)

| File | Vai trò |
|---|---|
| `triage.ts` | Chọn lượt nên đọc: tín hiệu (👎, citation không có trong tool result, lệnh ghi, tool lỗi, dont-know, proposal bị từ chối) + một mẫu ngẫu nhiên; bỏ trùng theo câu hỏi đã chuẩn hoá |
| `draft.ts` | Trace → case NHÁP: `expect` = TODO (cố ý không hợp lệ), `source: production`, `root: prod:<hash câu hỏi>` để chia dev/held-out ổn định |

Quy trình duyệt: người đọc trace → viết `expect` từ dữ liệu và requirements (KHÔNG chép câu assistant đã trả lời) → điền `covers` (nếu không khớp requirement nào: requirements thiếu, quay lại giai đoạn 1) → chuyển vào `cases/` → dòng CHANGELOG → test độ phủ và oracle vẫn xanh.
