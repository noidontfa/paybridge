# Semantic search (bậc 2) và retrieval eval: code mẫu

Đã typecheck và chạy test trong `packages/console-assistant/src` (2026-12-10), rồi gỡ ra; chưa gọi API embeddings thật.
Copy cả 4 file vào `packages/console-assistant/src/` trên một nhánh nháp để dùng.

- `docs-search.ts`: chia section và BM25 (Bài 4).
- `semantic-search.ts`: `embedSections` (lúc build), `semanticSearch` (lúc tìm), `rankByVector`, `rrf` (kết hợp BM25 và embeddings).
- `retrieval-eval.ts`: `scoreRetrieval`, tính recall@k, MRR và kết quả theo từng loại case.
- `retrieval-eval.test.ts`: 4 case mẫu; BM25 đạt recall@3 = 25% (chỉ trúng case exact-term).
