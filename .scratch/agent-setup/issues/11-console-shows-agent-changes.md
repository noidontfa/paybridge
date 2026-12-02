# 11: Console shows agent changes

**What to build:** Every place in the Console that shows who made a change shows an agent's changes as "Agent *label* (created by *name*)". See the [spec](../spec.md) (Audit, Console) and [ADR 0014](../../../docs/adr/0014-agent-changes-are-recorded-under-the-agent-key-and-its-creator.md).

**Blocked by:** 01 (Widen the audit Actor), 04 (Agent creates and updates a Test Pricing Plan)

**Status:** ready-for-agent

- [x] Each place that shows who made a change displays an agent's change in the "Agent *label* (created by *name*)" form.
- [x] A Super Admin's change still shows as made by the platform.
- [x] Existing changes display as they did before.
- [x] Console end-to-end test: a Pricing Plan created by an agent shows the agent's label.

## Comments

- No display code changed: since ticket 01 the API's `label` carries "Agent *label* (created by *name*)" (a Super Admin creator as the platform), and every Console place that shows a writer already prints `label` first. Unit tests now pin the agent and Super Admin forms in the Pricing Plan list and editor, the Pricing Table list and editor, the Publishable Keys list and the Webhook Endpoints list.
- Audit log, Payment status history and Webhook delivery "triggered by" are unchanged: no agent operation writes them. The API Keys list "Created by" is always a User.
- Not shown anywhere, as before for Users (the spec asks for the same places as other changes): who revoked a Publishable Key (only the creator is listed, so an agent revoking a User's key leaves no agent label on screen), and who deleted a Pricing Table or Webhook Endpoint.
- Operators (story 46) see the agent on Pricing Plans and Pricing Tables. Publishable Keys and Webhook Endpoints need Permissions an Operator does not hold.
- Mock mode: the Test store now holds one Pricing Plan an agent created (`seedAgentPricingPlan`, "Agent starter"). Regenerating the Test Mode docs screenshots would include it where Pricing Plans are listed.
- Console end-to-end test: `e2e/agent-changes.spec.ts` (mock mode). The API side of the label is covered by `test/identity/agent-actor.int-spec.ts`.
- Spec story 44 (no ticket): the Quickstart has a section "Let an AI agent set it up" (create an Agent key, call `/api/agent/pricing-plans`, review the change). It names only the operations that exist after tickets 04 and 07 (Pricing Plans, Webhook Endpoints). Tickets 05, 06, 08 and 09 should extend the "Today an agent can ..." paragraph; ticket 10 puts the MCP configuration in the "Connect your agent" step.

