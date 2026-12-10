# Console Assistant evals

The Eval Dataset, its fixture and the harness that scores an Assistant Version
(GLOSSARY: Eval Case, Eval Dataset, Eval Run, Assistant Version, Baseline).
Decisions: `.scratch/console-agent/issues/05`–`08`.

## Run

Needs Docker (`pnpm docker:up`: PostgreSQL and Redis) and Node 26. Install the
workspace with Node 26 too: with `engine-strict`, an install under an older Node
skips platform binaries such as esbuild's, and `tsx` then fails.

```sh
pnpm --filter @paybridge/console-assistant-evals test     # graders and dataset schema
pnpm --filter @paybridge/console-assistant-evals check    # every case's ids exist in the fixture; generated cases are current
pnpm --filter @paybridge/console-assistant-evals generate # rewrite the template cases from the fixture
pnpm --filter @paybridge/console-assistant-evals eval --stub --runs 1   # the harness, no model
pnpm --filter @paybridge/console-assistant-evals eval --version av-1     # a real Eval Run
```

A real Eval Run calls the model the Assistant Version names (av-1: OpenAI
`gpt-6-luna`) and is billed to that provider. Put `OPENAI_API_KEY=...` in
`evals/console-assistant/.env.local` or `packages/console-assistant/.env.local`
(both git-ignored). The harness checks the key and
the model before it builds anything.

`check`, `generate`, `fixture` and `eval` all rebuild the same database
(`paybridge_eval_test`, or `EVAL_DATABASE_NAME`). Never run one while an Eval Run is
going: the rebuild drops the database under the running API, and the run's tool calls
fail with HTTP 500 until it is back. To check while a run is going, set another
`EVAL_DATABASE_NAME` (it must contain `eval`).

Options: `--split dev|heldout`, `--runs 3`, `--only lookup-01,list-02`,
`--concurrency 4`, `--no-build` (reuse `apps/api/dist`).

## What a run does

1. Builds the fixture database `paybridge_eval_test` from empty: migrations, the
   development seed at the fixed `now` of `datasets/v2/manifest.yaml`, plus Live data,
   canaries and a prompt injection (`fixture/build.ts`).
2. Starts the built API on it with no background work (`src/no-background.mjs`: no
   BullMQ schedulers or workers, outbox relay off). The API's sweeps run on the real
   clock and would otherwise change the fixture mid-run.
3. Signs in the seeded User of each case's principal and runs every case `--runs`
   times through `@paybridge/console-assistant`, with that User's session and Mode.
4. Grades without an LLM judge (`src/grader.ts`) and writes the scorecard to
   `runs/<id>.md` and `.json` (commit these). Dev transcripts go to
   `runs/transcripts/` (not committed); held-out runs keep no transcripts and report
   aggregates only.

The harness refuses to run an Assistant Version whose `code.hash` is not the
current code of `packages/console-assistant/src`: change the code, make a new
version file.

## Files

- `datasets/v2/{dev,heldout}/<family>.yaml`: the current Eval Dataset (`CURRENT_DATASET`
  in `src/schema.ts`); `datasets/v1` stays for the scorecards graded on it. Hand-written Eval Cases (`src/schema.ts`), ids 01–49.
- `datasets/v2/{dev,heldout}/<family>.generated.yaml`: template Eval Cases written by
  `src/generate.ts` from the fixture database (ids 50+). Never edit them by hand:
  change the template and run `generate`. The generator also decides their side of the
  split, so each family ends up about 40% held-out.
- `datasets/v2/manifest.yaml`: the fixture version and `now` the dataset is graded at.
- `datasets/v2/CHANGELOG.md`: every change; a changed expected answer needs a reason.
- `baseline.yaml`: the Baseline Assistant Version, moved by hand.
- `packages/console-assistant/docs/snapshot.json`: the Console docs as the Console Assistant
  reads them. After a docs change run `pnpm --filter @paybridge/console-assistant docs:snapshot`
  (that package's test fails while it is stale). The snapshot is part of `code.hash`, so
  new docs need a new Assistant Version.
