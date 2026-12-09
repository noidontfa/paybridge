# 10: Checkout: the QR wait and the return page update live

**Status:** done

**Blocked by:** 01 (Login tokens and connection tickets are kept apart), 02 (The API publishes Realtime Updates after commit), 04 (The shared browser client)

Spec: [../spec.md](../spec.md) · [ADR 0009](../../../docs/adr/0009-browser-starts-payments-with-a-publishable-key.md)

**What to build:** A Customer paying by QR code sees the result as soon as they have paid, and the return page forwards them as soon as their Payment ends.
- **Ticket:** the checkout Payment create and read responses carry a Checkout ticket for that Payment.
- **Client:** the checkout page and the return page start the realtime client with it, fetching a new ticket by reading the Payment again. They read the Payment again on every update and every reconnect.
- **Polling:** about every 30 seconds while connected, and today's 2 seconds while not. The 5-minute limit is unchanged.
- **Host page:** nothing is added to the Embedded Checkout snippet or the host page.

- [x] Checkout Payment create and read responses include a Checkout ticket for that Payment and its Mode.
- [x] A Checkout ticket only ever receives updates about its own Payment.
- [x] Paying by QR shows the result on the checkout page within a second or two of the Payment ending.
- [x] The return page forwards the Customer within a second or two of the Payment ending.
- [x] Polling runs about every 30 seconds while connected and every 2 seconds while disconnected. The 5-minute limit still applies.
- [x] With WebSockets blocked, or the realtime URL setting empty, checkout behaves exactly as today.
- [x] The Embedded Checkout snippet and the host page are unchanged.
- [x] Tests cover the ticket on the responses at the API's integration seam, and the checkout and return pages with a fake client.

## Comments

- Every answer with a checkout Payment (create, resume, read, and the `payment` of a started attempt) has `realtimeTicket`. It is signed with `CheckoutClock`.
- That a Checkout ticket receives only its own Payment's updates rests on ticket 03's room tests; here the API test checks the ticket names that Payment, Organization and Mode.
- Both pages share `apps/checkout/src/realtime/payment-watch.ts`. They also read once on connecting, since a change before `ready` is announced by nothing.
- The 5-minute limit exists only on the return page, as before; the checkout window waits as long as it is open. While connected, the return page gives up at the same time as when polling.
- With WebSockets blocked, what the Customer sees and the 2-second polling are as before, but the client keeps retrying (backing off to every 30 seconds), and each retry reads the Payment once more for its ticket.
- Also fixed: a read in flight while an attempt ended the Payment could post `success` to the host page twice.
- Checked once by hand with the API, the realtime app and a browser (QR paid by signed fake callback): the checkout window and the return page showed the result in under 200 ms, with no CSP violation. No such end-to-end test is kept (spec).
