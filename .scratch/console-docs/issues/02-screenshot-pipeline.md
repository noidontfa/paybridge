# 02: Screenshot pipeline

**What to build:** A maintainer runs one command and every docs screenshot is regenerated from the Console in mock mode, at one fixed viewport in light mode, with sample data and placeholder keys only. The overview page shows the first screenshot. The script is run by hand, not in CI.

**Blocked by:** 01

**Status:** resolved

See [spec](../spec.md).

- [x] One command regenerates all screenshots into the Console's public docs folder
- [x] Not part of CI
- [x] Unit test: every image referenced by docs content exists
- [x] No real secret or customer data appears in any image
- [x] Playwright: images on the overview page load

## Comments

Intentionally unmet (first box): `pnpm docs:screenshots` regenerates the mock-mode images only. Four Quickstart images (checkout frame, Test Gateway page, sample shop result, Test-Mode Gateway Connections) need a real run and come from a second, by-hand command, `pnpm docs:screenshots:test-gateway`; it is also not part of CI. The Gateway Connections image is cropped to hide the signed-in seed admin's name. The tooling lives in `apps/console/e2e/docs-screenshots/`.

Resolved: `pnpm docs:screenshots:all` (in `apps/console`) now regenerates every image in one go. It checks that the real stack is up first (sample shop and real-mode Console), then runs the mock-mode shots and the real-run Test Gateway shots. The mock run uses its own Next folder (`.next-docs`) so it can start while the real Console is running.
