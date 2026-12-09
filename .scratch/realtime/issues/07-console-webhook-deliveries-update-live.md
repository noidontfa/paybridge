# 07: Console: Webhook deliveries update live

**Status:** done

**Blocked by:** 06 (Console: Reviews update live, with the Permission filter)

Spec: [../spec.md](../spec.md)

**What to build:** An Operator sees a Webhook delivery succeed or fail as soon as it happens, so they can resend a failed one straight away. The webhooks module raises *Webhook delivery finished* at the end of every delivery attempt, through the same publishing port. It requires `webhook-deliveries:view`. Webhooks to Organizations are unchanged.

- [x] Every Webhook delivery attempt, successful or failed, publishes *Webhook delivery finished* with the delivery's id to its Organization+Mode room, requiring `webhook-deliveries:view`, after its write commits.
- [x] A User without `webhook-deliveries:view` receives none of these updates.
- [x] The Webhook deliveries view refetches on these updates and on reconnect.
- [x] A failed publish never affects the Webhook delivery or its retries.
- [x] Tests cover the publishing at the API's integration seam and the view with a fake client.

## Comments

- Raised by `deliveryFinished` (`apps/api/src/webhooks/application/delivery-finished.ts`) through `publishAfterCommit` in the three places that record an attempt: `DeliverWebhook`, `SendWebhooksByHand.resend` (only if the row still existed) and `sendTest`. Skipped deliveries raise nothing. It goes to the Organization+Mode room with `webhook-deliveries:view`. `WebhooksModule` imports `RealtimeModule`; `DeliverWebhook` and `SendWebhooksByHand` take the `RealtimePublisher` as a last constructor argument.
- Console: `webhook-delivery.finished` reads `webhookDeliveryKeys.all` (list, detail, a Payment's deliveries) and `webhookEndpointKeys.all` (endpoint health comes from the latest attempts). The deliveries list and detail poll about every 30 s like the other live views. The status shows as "Delivered" in the list.
- Tests: `apps/api/test/realtime/webhook-delivery-updates.int-spec.ts`; `apps/console/src/features/webhooks/components/webhook-deliveries-live.test.tsx`.
