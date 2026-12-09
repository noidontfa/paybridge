# 07: Console: Webhook deliveries update live

**Status:** ready-for-agent

**Blocked by:** 06 (Console: Reviews update live, with the Permission filter)

Spec: [../spec.md](../spec.md)

**What to build:** An Operator sees a Webhook delivery succeed or fail as soon as it happens, so they can resend a failed one straight away. The webhooks module raises *Webhook delivery finished* at the end of every delivery attempt, through the same publishing port. It requires `webhook-deliveries:view`. Webhooks to Organizations are unchanged.

- [ ] Every Webhook delivery attempt, successful or failed, publishes *Webhook delivery finished* with the delivery's id to its Organization+Mode room, requiring `webhook-deliveries:view`, after its write commits.
- [ ] A User without `webhook-deliveries:view` receives none of these updates.
- [ ] The Webhook deliveries view refetches on these updates and on reconnect.
- [ ] A failed publish never affects the Webhook delivery or its retries.
- [ ] Tests cover the publishing at the API's integration seam and the view with a fake client.
