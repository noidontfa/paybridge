# Báo cáo lỗi sau một Eval Run

- `analyze-run.mjs`: đọc `runs/<id>.json`, transcript và file nhãn, in báo cáo Markdown (6 phần). Không sửa gì trong repo.
- `failure-labels.av-1.yaml`: error analysis của Eval Run `20261209-0939-av-1-dev`; 17 nhãn, 5 failure mode, phủ 37/37 lượt trượt. Mọi nhãn `status: read` (đã đọc transcript).
- `sample-report.av-1.md`: output thật của script.

Chạy từ `evals/console-assistant` (Node 26):

    node ../../.scratch/learn-assistant/code/report/analyze-run.mjs \
      runs/20261209-0939-av-1-dev.json \
      ../../.scratch/learn-assistant/code/report/failure-labels.av-1.yaml \
      [--baseline runs/<older>.json] [--out report.md]

Đã kiểm tra 10/12/2026: chạy trên run thật; phần Baseline thử bằng một bản scorecard giả (list-03 2/3 → 0/3 hiện là "tệ đi", agg-02 1/3 → 2/3 là "tốt lên", +1.0 điểm < spread 2.4 → "chưa kết luận").
