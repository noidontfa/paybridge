# 02: Screenshot pipeline

**What to build:** A maintainer runs one command and every docs screenshot is regenerated from the Console in mock mode, at one fixed viewport in light mode, with sample data and placeholder keys only. The overview page shows the first screenshot. The script is run by hand, not in CI.

**Blocked by:** 01

**Status:** ready-for-agent

See [spec](../spec.md).

- [ ] One command regenerates all screenshots into the Console's public docs folder
- [ ] Not part of CI
- [ ] Unit test: every image referenced by docs content exists
- [ ] No real secret or customer data appears in any image
- [ ] Playwright: images on the overview page load
