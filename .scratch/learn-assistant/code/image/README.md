# Image Request (Bài 7)

- `image-request.ts`: `imagePromptProblems` (kiểm tra bằng code: không id, không email, độ dài hợp lý) và `renderImage` (chạy **ngoài** `runTurn`, sau khi User xác nhận; lưu ảnh, chỉ trả về `imageId`).
- `image-request.test.ts`: 3 test với `MockImageModelV4`, không tốn tiền.

Đã kiểm tra 10/12/2026: 3 test đạt, typecheck sạch, rồi gỡ khỏi repo.
Chạy lại: chép hai file vào `packages/console-assistant/src/`, `nvm use 26`, `pnpm vitest run src/image-request.test.ts`.
