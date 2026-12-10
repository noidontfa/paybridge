# Console Assistant (LLM agents) Resources

## Knowledge

- [AI SDK docs: Agents overview](https://ai-sdk.dev/docs/agents/overview)
  Định nghĩa agent = LLM + tools + loop, đúng thư viện `ai` mà package dùng. Bản offline khớp version: `packages/console-assistant/node_modules/ai/docs/03-agents/`. Dùng cho: mọi thứ về loop.
- [AI SDK docs: Loop Control](https://ai-sdk.dev/docs/agents/loop-control)
  `stopWhen`, `isStepCount`, `hasToolCall`, tool không có `execute` thì loop dừng. Dùng cho: hiểu vì sao `runTurn` dừng ở `final_answer`.
- [AI SDK docs: Tools and Tool Calling](https://ai-sdk.dev/docs/ai-sdk-core/tools-and-tool-calling)
  Tool = description + inputSchema + execute; multi-step calls. Dùng cho: thêm tool mới.
- AI SDK docs offline: `03-ai-sdk-core/30-embeddings.mdx`, `31-reranking.mdx`, `35-image-generation.mdx`
  Dùng cho: bài RAG và image generation sau này.
- [Anthropic: Building effective agents](https://www.anthropic.com/engineering/building-effective-agents)
  Bài nền tảng: workflow vs agent, "augmented LLM" (retrieval + tools + memory), nên bắt đầu đơn giản. Lưu ý: tooling cụ thể trong bài đã cũ (12/2024), ý tưởng thì vẫn đúng.
- [Anthropic: Writing effective tools for agents](https://www.anthropic.com/engineering/writing-tools-for-agents)
  Chọn tool nào để làm, viết description như cho người mới vào team, trả về context có ý nghĩa, tiết kiệm token, lỗi chỉ cho model cách sửa. Dùng cho: mọi tool mới (Bài 2, Bài 4).
- [OpenAI: Prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching)
  Khớp prefix, breakpoint, TTL, giá đọc và ghi cache. Dùng cho: chi phí và latency.
- [Anthropic: Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)
  Eval là gì, transcript vs outcome, chấm kết quả chứ không chấm đường đi, pass@k vs pass^k. Dùng cho: các bài về Eval Run và độ ổn định.
- [Anthropic: Contextual Retrieval](https://www.anthropic.com/engineering/contextual-retrieval)
  RAG kinh điển (chunk, embed, top-K); kho dưới 200k token thì đưa cả vào prompt; BM25 bắt tên riêng và mã; contextual embeddings và reranking; đo bằng 1 − recall@20. Dùng cho: chọn bậc RAG (Bài 4).
- [OpenAI: Embeddings guide](https://developers.openai.com/api/docs/guides/embeddings) và [OpenAI: Data controls](https://developers.openai.com/api/docs/guides/your-data)
  Danh sách embedding model, số chiều, rút ngắn bằng `dimensions`, MTEB, pages per dollar; chính sách giữ dữ liệu và ZDR của từng endpoint. Dùng cho: chọn embedding model (Bài 5).
- [MTEB / MMTEB](https://github.com/embeddings-benchmark/mteb) · [danh sách benchmark](https://docs.mteb.org/overview/available_benchmarks/)
  Benchmark chung cho embedding, có bảng đa ngôn ngữ và VN-MTEB. Dùng để chọn ra vài model đáng thử, không thay được eval trên dữ liệu của mình.
- [Cormack, Clarke & Büttcher 2009: Reciprocal Rank Fusion](https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf)
  Kết hợp nhiều bảng xếp hạng bằng Σ 1/(k + thứ hạng), k = 60. Dùng cho: tìm kiếm kết hợp BM25 và embeddings.
- [Okapi BM25 (Wikipedia)](https://en.wikipedia.org/wiki/Okapi_BM25)
  Công thức BM25 và ý nghĩa của k1, b. Dùng cho: tự cài đặt hoặc tinh chỉnh tìm kiếm theo từ khoá.
- [Hamel Husain: AI Evals FAQ](https://hamel.dev/blog/posts/evals-faq/) và [Your AI Product Needs Evals](https://hamel.dev/blog/posts/evals/)
  Góc nhìn của người làm thực tế: error analysis trước (open coding → axial coding → saturation), chấm pass/fail nhị phân, assertion bằng code khi kỳ vọng khách quan, kiểm chứng LLM judge bằng TPR/TNR. Dùng cho: chọn con số đo cho một dự án hay tính năng mới.
- [Chen et al. 2021: Evaluating Large Language Models Trained on Code](https://arxiv.org/abs/2107.03374)
  Nguồn gốc của pass@k (HumanEval). Dùng cho: tra định nghĩa và cách ước lượng.
- [Yao et al. 2024: τ-bench](https://arxiv.org/abs/2406.12045)
  Nguồn gốc của pass^k: độ ổn định của agent dùng tool qua nhiều lần chạy. Dùng cho: Bài 5 về độ ổn định.
- AI SDK docs offline: `packages/console-assistant/node_modules/ai/docs/03-ai-sdk-core/25-settings.mdx` (`timeout`, `maxRetries`) và `60-telemetry.mdx` (OpenTelemetry qua `@ai-sdk/otel`)
  Đúng phiên bản `ai@7.1.1` repo đang dùng. Dùng cho: rào chắn thời gian và trace (Bài 6).
- Tài liệu trong repo: `GLOSSARY.md` (Console Assistant, Assistant Version, Eval Case, Eval Run, Baseline), `docs/adr/0019-*`, `.scratch/console-agent/issues/01–11`, `evals/console-assistant/README.md`.
  Nguồn sự thật cho các quyết định riêng của PayBridge.

## Wisdom (Communities)

- Chưa chọn. Sẽ đề xuất khi tới các câu hỏi cần kinh nghiệm thực tế (ví dụ vận hành eval trên production).

## Gaps

- Nguồn chất lượng cao về giám sát agent trên production (observability, online eval) cho TypeScript.

- [AI SDK: Observability integrations](https://ai-sdk.dev/providers/observability) · [Langfuse: Vercel AI SDK](https://langfuse.com/integrations/frameworks/vercel-ai-sdk) · [Langfuse: Self-hosting](https://langfuse.com/self-hosting)
  Danh sách công cụ nhận telemetry từ AI SDK; cách nối Langfuse với AI SDK 7; các thành phần cần có khi tự host. Dùng cho: thu thập chỉ số trên production (sau Bài 6).
- [OpenTelemetry: GenAI semantic conventions](https://opentelemetry.io/docs/specs/semconv/gen-ai/gen-ai-spans/)
  Tên chuẩn cho span và thuộc tính của các lần gọi LLM (vẫn ở mức Development). Dùng cho: khi chuyển trace giữa các công cụ.

- [OpenAI: Image generation guide](https://developers.openai.com/api/docs/guides/image-generation) · [OpenAI: Pricing](https://developers.openai.com/api/docs/pricing)
  Các model gpt-image, giới hạn (chữ, bố cục, latency), công cụ tính chi phí. Mục /v1/images trong trang Data controls nói về ZDR. Dùng cho: Bài 7.
- AI SDK docs offline: `03-ai-sdk-core/35-image-generation.mdx` (`generateImage`, `revisedPrompt`, `MockImageModelV4` trong `ai/test`)

- [Hamel Husain & Shreya Shankar: Why is error analysis so important…](https://hamel.dev/blog/posts/evals-faq/why-is-error-analysis-so-important-in-llm-evals-and-how-is-it-performed.html): open coding, axial coding, đếm failure mode, bão hoà, "benevolent dictator". Dùng cho: Bài 9 (báo cáo lỗi).
- [Hamel Husain: A Field Guide to Rapidly Improving AI Products](https://hamel.dev/blog/posts/field-guide/): ví dụ error analysis thực tế. Dùng cho: Bài 9.
- [Anthropic: Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents), các mục "Going from zero to one" và "Capability vs. regression evals": eval-driven development, capability eval bắt đầu thấp, "graduate" thành regression, Swiss Cheese Model. Dùng cho: Bài 10 (pipeline).
- [Anthropic: Writing effective tools for agents](https://www.anthropic.com/engineering/writing-tools-for-agents) và [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents): chọn tool theo luồng công việc thật; khi nào cần agent. Dùng cho: Bài 11 (giai đoạn yêu cầu).
- Bài 13: Anthropic, Demystifying evals for AI agents (grader code/model/người; đọc transcript) và Hamel & Shreya, AI Evals FAQ (khi nào code, khi nào LLM judge). Code tương ứng: evals/console-assistant/src/{grader,run,report}.ts.
- Bài 14: Anthropic, Writing effective tools for agents (lỗi có hướng dẫn, cải thiện tool bằng eval) và Building effective agents. Code tương ứng: packages/console-assistant/src/{loop,tools,version}.ts; AI SDK MockLanguageModelV4 (ai/test).
- Bài 15: Anthropic, Demystifying evals for AI agents (Swiss Cheese Model; lỗi người dùng báo → test case) và Hamel & Shreya, error analysis trên trace thật (đọc cả trace không có dấu hiệu lỗi).
