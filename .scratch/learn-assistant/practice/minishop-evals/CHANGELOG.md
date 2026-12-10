# MiniShop Eval Dataset

## minishop-v2 (2026-12-10)
- cases/production.yaml: 3 case từ production (tuần giả lập 8–14/6, Bài 15), root prod:may-delivered: số đơn đã giao trong tháng 5 = 15 (vi MANAGER, vi STAFF "tháng trước", en). Đáp án tính từ data.ts theo D3, không lấy từ câu trả lời của assistant.
- Requirements thêm D3 (tháng theo giờ Việt Nam).
- Kết quả minishop-v1 và v2 không so trực tiếp: dataset đổi.
- Reviewed by: <second reviewer>

## minishop-v1 (2026-12-10)
- Initial dataset: hand-written cases (cases/hand.yaml) and template cases (cases/generated.yaml, from generate.ts).
- Fixture: minishop/data.ts with 15 May orders added so Hanoi has 23 orders (> listOrders' default 20, gap G1).
- cases/extra.yaml: 7 case viết tay lấp 7 lỗ hổng độ phủ (I2, I8, I10, family list và audit, S2, multi-turn).
- tpl:cancel: thêm biến thể tiếng Anh (6 case mới, cùng root tpl:cancel).
- Reviewed by: <second reviewer>
