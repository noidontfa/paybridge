# __NAME__ assistant

This folder builds an assistant on top of an existing system with the assistant kit. The process is eval-first: requirements → dataset → harness → agent → ops → production cases back into the dataset.

## Work in order

Follow the 11 steps of `README.md` in order. Step 1 reads `inputs/` (what the user knows about the base system); when an item listed in `inputs/README.md` is missing, ask for it. A step is done when its "Xong khi" check shows the stated result: run it and quote the output before starting the next step. The user owns four decisions: signing `requirements.md`, the release gates and alert rules, where data goes and how long logs are kept, and every case or release review. Draft each one, then ask.

## Rules

- `lib/` is the shared kit. Change it in `__KIT__/template` and copy it back, so every project stays on one version.
- Compute every expected value in a case from the fixture and `requirements.md`.
- Tools call the base system with the signed-in user's own session. Scope, status checks, definitions and paging live in tool code, each covered by a scripted test (`agent/scripted.ts`).
- The oracle (`node evals/run-eval.ts --agent oracle --split all`) stays at 100%; anything less means a case or the grader is wrong.
- A version that has an Eval Run is immutable: a change under `lib/04-agent` or `agent/` gets the next id (`__PREFIX__-2`, …) with `change:` naming the failure mode it targets. `node agent/pin.ts` is for versions that never ran.
- `--agent ai` calls OpenAI and costs money: ask the user before each run.
- When a case or a failure maps to no line of `requirements.md`, update `requirements.md` first.

## Worked example

Every file here has a filled-in MiniShop counterpart: `__KIT__/practice/requirements.minishop.md`, `__KIT__/practice/minishop-evals/`, `__KIT__/practice/minishop-agent/`, `__KIT__/practice/minishop-ops/`. A real system built the same way: PayBridge's `packages/console-assistant` and `evals/console-assistant`. Process: `__KIT__/reference/playbook.html`; steps in detail: `__KIT__/reference/apply-template.html`.
