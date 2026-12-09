# 10: Checkout: the QR wait and the return page update live

**Status:** ready-for-agent

**Blocked by:** 01 (Login tokens and connection tickets are kept apart), 02 (The API publishes Realtime Updates after commit), 04 (The shared browser client)

Spec: [../spec.md](../spec.md) · [ADR 0009](../../../docs/adr/0009-browser-starts-payments-with-a-publishable-key.md)

**What to build:** A Customer paying by QR code sees the result as soon as they have paid, and the return page forwards them as soon as their Payment ends.
- **Ticket:** the checkout Payment create and read responses carry a Checkout ticket for that Payment.
- **Client:** the checkout page and the return page start the realtime client with it, fetching a new ticket by reading the Payment again. They read the Payment again on every update and every reconnect.
- **Polling:** about every 30 seconds while connected, and today's 2 seconds while not. The 5-minute limit is unchanged.
- **Host page:** nothing is added to the Embedded Checkout snippet or the host page.

- [ ] Checkout Payment create and read responses include a Checkout ticket for that Payment and its Mode.
- [ ] A Checkout ticket only ever receives updates about its own Payment.
- [ ] Paying by QR shows the result on the checkout page within a second or two of the Payment ending.
- [ ] The return page forwards the Customer within a second or two of the Payment ending.
- [ ] Polling runs about every 30 seconds while connected and every 2 seconds while disconnected. The 5-minute limit still applies.
- [ ] With WebSockets blocked, or the realtime URL setting empty, checkout behaves exactly as today.
- [ ] The Embedded Checkout snippet and the host page are unchanged.
- [ ] Tests cover the ticket on the responses at the API's integration seam, and the checkout and return pages with a fake client.
