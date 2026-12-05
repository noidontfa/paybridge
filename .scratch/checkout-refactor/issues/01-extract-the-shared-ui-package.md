# 01: Extract the shared UI package

**What to build:** the Console takes its theme and the components the checkout app will also use from a new shared UI package, and looks and behaves exactly as before. Spec: [../spec.md](../spec.md).

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] A new shared UI package holds the theme (colours, radius, shadows, control sizes, focus indicator, type scale) and the shared components.
- [ ] Only what both apps will use is moved; navigation, charts, data tables and other Console-only parts stay in the Console.
- [ ] The theme is defined in one place.
- [ ] The Console has no visible change.
- [ ] The Console's unit, component and end-to-end tests, type check, lint and build pass.
