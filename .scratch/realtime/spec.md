Status: ready-for-agent

# Spec: Realtime Updates

Source: grilling session on 2026-12-09. Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md); this spec adds one term, **Realtime Update**. Architecture: [ADR 0017](../../docs/adr/0017-realtime-updates-are-lossy-hints-over-redis-on-raw-ws.md) (lossy hints, published after commit through Redis, raw `ws`), [ADR 0018](../../docs/adr/0018-realtime-connections-authenticate-with-single-use-tickets.md) (single-use connection tickets signed by the API). Builds on [ADR 0002](../../docs/adr/0002-postgresql-source-of-truth-bullmq-dispatch.md), [ADR 0004](../../docs/adr/0004-console-reaches-api-only-through-its-bff.md), [ADR 0008](../../docs/adr/0008-short-lived-jwt-with-db-checked-sensitive-writes.md), [ADR 0009](../../docs/adr/0009-browser-starts-payments-with-a-publishable-key.md) and [ADR 0011](../../docs/adr/0011-mode-is-a-second-scope-inside-an-organization.md).

## Problem Statement

An Operator watching the Console does not see a Payment succeed, a Review open or a Webhook delivery fail until they reload the page or the page polls again. When several Operators work the same Reviews, one of them can start resolving a Review that a colleague already closed. A Customer waiting on a QR code or on the return page sees the result only when the checkout page next asks the API. It asks every 2 seconds for up to 5 minutes, which loads the API for every waiting Customer and still feels slow.

Neither page can be told that something changed. Each one keeps asking.

## Solution

A new service, the realtime app, keeps a WebSocket open to each Console and Checkout page. When something a page shows changes, the API sends a **Realtime Update** through the realtime app, and the page reads the data again at once. A Realtime Update says only what changed (its kind and an id), never the new data, and it may be lost. Pages keep polling slowly as a safety net, so a lost Realtime Update shows up within about 30 seconds and nothing gets worse than today.

The realtime app has no business logic and never calls the API. A page proves who it is with a short-lived, single-use connection ticket that the API signs: the Console's BFF gets one for its User, and Checkout gets one with its Payment. The realtime app checks the ticket on its own and puts the socket only where the ticket allows: one Organization and Mode for a User, one Payment for a Customer. Mode isolation and Organization isolation hold on the socket exactly as they do over HTTP.

## User Stories

### Operators and Organization Admins in the Console

1. As an Operator, I want the Payments list to show a Payment's new status as soon as it changes, so that I do not have to reload to see a Payment succeed, expire or get cancelled.
2. As an Operator, I want a Payment's detail page to show its new status and attempts as soon as a PaymentTransaction changes, so that I can follow a Payment while a Customer is paying.
3. As an Operator, I want a new Review to appear in the Reviews list as soon as Core opens it, so that I can start on it without waiting.
4. As an Operator, I want a Review to leave the open Reviews list as soon as it closes, by automatic re-query or by a colleague's resolution, so that I do not start resolving a Review that is already closed.
5. As an Operator viewing a Review that a colleague just resolved, I want the page to show it as resolved, so that I do not submit a second resolution.
6. As an Operator, I want a Webhook delivery's success or failure to show in the Webhooks view as soon as it happens, so that I can resend a failed delivery straight away.
7. As an Operator, I want to see only Realtime Updates for my own Organization, so that nothing about another Organization ever reaches my browser.
8. As an Operator in Test Mode, I want to receive only Test Mode Realtime Updates, so that Test and Live never mix on my screen.
9. As an Operator, I want switching Mode in the Console to switch which Realtime Updates I receive, so that the page I see after switching stays current.
10. As a User without permission to view Webhook deliveries, I want to receive no Realtime Updates about them, so that the socket never shows me more than the API would.
11. As a User without permission to view Payments, I want to receive no Realtime Updates about Payments or Reviews, so that Permissions mean the same thing on the socket as over HTTP.
12. As an Operator, I want the page to read everything again after the connection drops and comes back, so that I never act on a page that missed a change while it was offline.
13. As an Operator on a network that blocks WebSockets, I want the Console to keep working by polling, so that realtime is an improvement and never a requirement.
14. As an Operator, I want a change to show within about 30 seconds even if its Realtime Update was lost, so that the page is never stale for long.
15. As an Operator, I want the realtime connection to need no extra sign-in, so that it just works once I am signed in to the Console.
16. As an Operator who leaves a tab open all day, I want the connection to keep renewing itself without my noticing, so that the page stays current.
17. As an Organization Admin, I want a User I deactivate to stop receiving Realtime Updates at once, so that a departing colleague cannot keep watching Payments.
18. As an Organization Admin, I want a User whose Role I change to keep only the Realtime Updates their new Role allows, so that removing a Permission takes effect on the socket too.

### Super Admins

19. As a Super Admin viewing an Organization in the Console, I want to receive Realtime Updates for that Organization and Mode, so that I see the same current page an Operator would.
20. As a Super Admin switching to another Organization, I want to stop receiving the previous Organization's Realtime Updates, so that what I hear always matches what I am looking at.
21. As a Super Admin suspending an Organization, I want every open connection of that Organization's Users closed at once, so that suspension takes effect on the socket immediately.

### Customers in Checkout

22. As a Customer paying by QR code, I want the checkout window to show the result as soon as I have paid, so that I am not left wondering whether the payment went through.
23. As a Customer on the return page, I want to be forwarded as soon as my Payment ends, so that I get back to the Organization's site without waiting.
24. As a Customer, I want to receive Realtime Updates only about my own Payment, so that nothing about other Customers' Payments reaches my browser.
25. As a Customer whose connection drops while paying, I want the checkout window to keep checking my Payment, so that I still see the result.
26. As a Customer behind a network that blocks WebSockets, I want checkout to behave as it does today, so that I can still pay and see the outcome.
27. As a Customer, I want checkout to need no sign-in and no extra step for realtime, so that paying stays as simple as before.

### Organizations and their developers

28. As an Organization, I want Realtime Updates to change nothing about the Webhooks my system receives, so that my integration keeps working as before.
29. As a developer embedding the Embedded Checkout, I want realtime to add no script or dependency to my host page, so that my page stays as light as before.
30. As an Organization, I want a Realtime Update never to carry Payment data, so that what crosses the socket is less than what the API already shows.

### PayBridge engineers and operators of the platform

31. As a PayBridge engineer, I want the realtime app to hold no business logic, so that every rule stays in the API and is decided once.
32. As a PayBridge engineer, I want the realtime app to never call the API or the database, so that it keeps working while the API is slow or down and reconnect storms never land on the API.
33. As a PayBridge engineer, I want the API to send a Realtime Update only after its transaction has committed, so that no page hears about a change that was rolled back.
34. As a PayBridge engineer, I want a failed Realtime Update publish to be logged and never to fail the request, so that realtime can never break a Payment.
35. As a PayBridge engineer, I want to run several realtime instances behind a load balancer without sticky sessions, so that I can scale to thousands of open connections.
36. As a PayBridge engineer, I want the API to need no knowledge of where or how many realtime instances run, so that scaling realtime needs no API change.
37. As a PayBridge engineer, I want the room names, Realtime Update kinds and Redis channel defined in one shared package, so that the API and the realtime app can never disagree about them.
38. As a PayBridge engineer, I want one shared browser client for Console and Checkout that handles reconnection, heartbeat and refetch on reconnect, so that this logic is written and tested once.
39. As a PayBridge engineer, I want a connection ticket that can never be used as a login token, and a login token that can never open a socket, so that one leaked credential cannot do the other's job.
40. As a PayBridge engineer, I want a ticket to open exactly one connection and to expire within a minute, so that a copied ticket is close to useless.
41. As a PayBridge engineer, I want tickets kept out of URLs, so that they never end up in ingress or proxy access logs.
42. As a PayBridge engineer, I want connections that never authenticate to be closed within seconds, so that idle unauthenticated sockets cannot pile up.
43. As a PayBridge engineer, I want connections only from the Console's and checkout app's origins, so that another site cannot open a socket with a ticket it got hold of.
44. As a PayBridge engineer, I want every connection to end after at most one hour and reconnect with a fresh ticket, so that a missed revocation cannot keep a socket open forever.
45. As a PayBridge engineer, I want dead connections detected and closed, so that instances do not hold sockets for browsers that have gone.
46. As a PayBridge engineer, I want the realtime app to pick up a rotated signing key without a deploy, so that key rotation (ADR 0008) keeps working.
47. As a PayBridge engineer, I want to run the realtime app locally with `pnpm dev` and the existing Redis, so that working on it needs no extra setup.
48. As a PayBridge operator, I want logs for refused connections, failed publishes and revocation closures, so that I can tell when realtime is misbehaving.
49. As a PayBridge operator, I want a health endpoint on the realtime app, so that the load balancer and deploys can tell when an instance is ready.

## Implementation Decisions

### The realtime app

- A new NestJS application, `@paybridge/realtime`, using raw WebSockets through the Nest `ws` platform adapter. No Socket.IO (ADR 0017).
- It runs as its own service on its own host behind the public ingress, scaled horizontally on 2+ instances, sized for thousands of open sockets. No sticky sessions.
- **Push-only.** The only message a client sends is its first message, `{ type: 'auth', ticket }`. Everything a client does still goes over HTTP: through the BFF for the Console, to `/api/checkout` for Checkout.
- **Connect sequence:**
  1. Refuse the upgrade unless `Origin` is in the allowlist (an environment variable holding the Console and checkout origins).
  2. Wait up to 5 seconds for the auth message, otherwise close.
  3. Verify the ticket: ES256 signature against the cached JWKS, `iss`, `aud === "realtime"`, `exp`.
  4. Claim the ticket's `jti` in Redis with `SET NX` and a 60-second expiry, and refuse a ticket already claimed.
  5. Join the rooms the ticket names.

  Each refusal closes the socket with a distinct close code, so the client knows whether to fetch a new ticket or give up.
- **Rooms come only from the ticket** and never change for the life of a socket. Changing Mode, or a Super Admin changing Organization, means a new socket with a new ticket.
  - A Console ticket puts the socket in the room for its Organization and Mode.
  - A Checkout ticket puts it in the room for its Payment.
- **Permission filter on delivery.** A Realtime Update published to an Organization+Mode room carries the Permission needed to receive it. The realtime app delivers it only to sockets whose ticket holds that Permission. Updates about Payments and Reviews need `payments:view`. Updates about Webhook deliveries need `webhook-deliveries:view`.
- **Fan-out:** every instance subscribes to the realtime Redis channel and delivers each message to its own matching sockets. Every instance receives every message, and sharding is out of scope.
- **Revocation:** the realtime app listens for revocation messages on the same channel and closes every socket of the named User, or every socket of the named Organization.
- **Lifetime:** every socket is closed after at most 1 hour with a close code that tells the client to reconnect with a fresh ticket.
- **Heartbeat:** server pings about every 30 seconds and terminates sockets that missed a pong.
- **JWKS:** fetched from the API's `/.well-known/jwks.json` at startup and cached by `kid`. It is fetched again when a ticket names an unknown `kid`, rate-limited.
- A health endpoint reports readiness: Redis subscribed and JWKS loaded.
- Logs record refused connections (with the reason), revocation closures and lifetime closures. Tickets are never logged.

### The shared package `@paybridge/realtime`

- `/contract` entry point holds types and constants only, safe to import from the API:
  - the Redis channel name
  - room naming: an Organization+Mode room and a Payment room
  - the Realtime Update kinds
  - the published message envelope: room, kind, id, and the Permission required, when there is one
  - the revocation message: by User or by Organization
  - the ticket claims for both ticket kinds
  - the close codes
- `/client` entry point holds the browser client shared by Console and Checkout:
  - Its input is a function that fetches a fresh ticket.
  - It opens the socket and sends the ticket as the first message.
  - It reconnects with jittered exponential backoff and a fresh ticket every time.
  - It reports two things to the page: "a Realtime Update arrived" (kind, id) and "reconnected, read everything again".
  - It also reports whether it is connected, so the page can choose its polling interval.
  - It has no dependencies beyond the browser's `WebSocket`.
- **Realtime Update kinds in v1:**
  - Payment changed (any Payment or PaymentTransaction status change, including a new attempt). Sent to the Organization+Mode room and the Payment room.
  - Review opened or closed. Sent to the Organization+Mode room.
  - Webhook delivery finished, succeeded or failed. Sent to the Organization+Mode room.

  Each carries only its kind and the id of what changed: the Payment, the Review or the Webhook delivery.

### API: publishing Realtime Updates

- Realtime Updates are **not** written to the outbox (ADR 0017). The API publishes them directly to Redis once the transaction that made the change has committed.
- The transaction runner gains a way for work inside `run` to raise Realtime Updates.
  - Raised updates are held until the transaction commits, then published.
  - They are discarded if it rolls back.
  - Writes made outside a transaction publish straight after the write succeeds.
  - Nothing publishes from inside an open transaction.
- Publishing is best-effort: a failed publish is logged at warning level with the update's kind and id, is never retried, and never fails or slows the request or the job.
- Publishing sits behind a port, so Core and the webhooks module raise Realtime Updates without knowing about Redis.
- Places that raise Realtime Updates:
  - every Payment status transition and PaymentTransaction transition Core records (Payment changed)
  - opening and closing a Review, by automatic re-query or by resolution (Review opened or closed)
  - the end of every Webhook delivery attempt (Webhook delivery finished)
- Payment Events, the outbox and Webhooks to Organizations are unchanged.

### API: connection tickets

- `identity` signs tickets with its existing ES256 key and publishes them under the same JWKS. Claims: `iss`, `aud: "realtime"`, a unique `jti`, `exp` 60 seconds after `iat`, plus one of:
  - **Console ticket:** the User, Role, Organization (for a Super Admin, the Organization they are viewing), Mode and Permissions.
  - **Checkout ticket:** the Payment, its Organization and its Mode.
- A new endpoint issues a Console ticket to the signed-in User for the Organization and Mode they are viewing.
  - The Mode is the User's current Console Mode.
  - A Super Admin names the Organization, and an Organization's User can only get a ticket for their own Organization.
  - It needs only the access token, with no database lookup.
- The checkout Payment read and create responses carry a Checkout ticket for that Payment. The checkout page gets a fresh ticket each time it reads its Payment, which it does on every reconnect anyway.
- **Audience separation:** login tokens are signed with `aud: "api"`. The API refuses any token whose `aud` is present and is not `"api"`, so a ticket never works as a login token. Login tokens issued before this change carry no `aud` and stay valid for their remaining ≤5 minutes. Making `aud: "api"` mandatory is a later change.
- **Revocation:** whenever `identity` revokes refresh tokens (a User is deactivated, a Role changes, a password changes, or an Organization is suspended), it also publishes a revocation message for that User or Organization, best-effort and after commit like any Realtime Update.

### Console

- A new BFF route gets a Console ticket from the API, using the User's access token from the httpOnly cookie, and returns only the ticket. The browser never sees the access token (ADR 0004, ADR 0008).
- The Console starts one realtime client for the Organization and Mode on screen, and starts a new one when either changes.
- On "Realtime Update arrived" the Payments list and detail, the Reviews list and detail, and the Webhook deliveries view refetch the matching queries. On "reconnected" they refetch everything shown.
- Polling stays as a safety net: about every 30 seconds while the socket is connected, and at today's rate while it is not.
- Mock mode supplies a fake realtime client, so the Console runs and its tests run without a realtime app.

### Checkout

- The checkout page and the return page start a realtime client with the ticket from their Payment response, and fetch a new ticket by reading the Payment again.
- On "Realtime Update arrived", and on "reconnected", they read the Payment again.
- Polling stays: about every 30 seconds while the socket is connected, and today's 2 seconds while it is not. The existing 5-minute limit on waiting is unchanged.
- Nothing is added to the Embedded Checkout snippet or to the host page. The client runs only inside PayBridge's checkout window and return page.

### Local development and deployment

- The realtime app runs under the monorepo's `dev` task against the existing Redis in docker-compose.
- The ingress gains a host for the realtime app. Its environment holds the Redis URL, the API's JWKS URL, the origin allowlist and the port.
- The Console and checkout app gain a setting with the realtime app's URL. When it is empty, they skip realtime and only poll.

## Testing Decisions

- **What makes a good test here:** it exercises behaviour through a public boundary (a real socket, an HTTP endpoint, a message on the Redis channel, a page's visible state) and never reaches into rooms, maps or internal handlers. For example, a test should check that a socket with a Test Mode ticket never receives a Live Realtime Update, not that a room map has a certain key.
- **Seam 1, the realtime app as a black box.** Tests boot the app in-process against real Redis, connect real WebSocket clients, authenticate with tickets signed by a test key served as a JWKS, `PUBLISH` contract messages to the channel, and check what each socket receives and when it is closed. They cover:
  - Origin refusal
  - the auth timeout
  - bad signature, wrong `aud`, expired ticket, reused ticket
  - room routing by Organization, Mode and Payment
  - the Permission filter
  - revocation by User and by Organization
  - the 1-hour lifetime and the heartbeat, with an injected clock and short intervals
  - an unknown `kid` triggering a JWKS refetch
  - two app instances sharing one Redis, each delivering to its own sockets
- **The shared client** is tested against the same in-process realtime app:
  - first-message auth
  - reconnect with backoff
  - a fresh ticket on each reconnect
  - "reconnected" reported after every reconnect
  - the right reaction to each close code
- **Seam 2, the API's existing integration tests**, in the style of the existing outbox relay, sign-in and checkout payment integration tests:
  - The Console ticket endpoint: claims per Role, Mode and the Super Admin's chosen Organization, and refusal of another Organization.
  - The ticket on checkout Payment responses.
  - Login tokens carry `aud: "api"`, and the API refuses a ticket and any other `aud` while still accepting a token with no `aud`.
  - Revocation messages appear on deactivation, Role change, password change and Organization suspension.
  - Realtime Update publishing, observed by subscribing to the Redis channel in the test:
    - the right kind, id, room and Permission for each Payment transition, Review opened or closed, and Webhook delivery result
    - nothing published when the transaction rolls back
    - the request still succeeds when Redis publishing fails
- **Seam 3, Console and Checkout pages, at their existing seams** (vitest, plus Playwright with the Console's mock mode). The realtime client is faked at its interface: the tests send "update arrived" and "reconnected" and check that the right data is read again and that the polling interval switches with the connection state. The BFF ticket route is tested next to the existing BFF handler tests.
- No end-to-end test runs the API, the realtime app and a browser together in v1. The Redis contract in the shared package is the boundary that seams 1 and 2 both test against.

## Out of Scope

- Messages from clients to the server beyond the first auth message. All actions stay on HTTP.
- Guaranteed or replayed delivery, storing Realtime Updates, or catching up on missed ones. Pages read again instead.
- Realtime Updates for an Organization's own system or its end users (a general message service, like Pusher). Webhooks remain the way Organizations hear about Payment Events.
- Realtime Updates for Pricing Plans, Pricing Tables, Publishable Keys, API Keys, Users, Gateway Connections, Test Gateway status or Callbacks.
- Sharding rooms across instances, and capacity beyond thousands of open connections.
- Making `aud: "api"` mandatory on login tokens.
- Any change to the Embedded Checkout snippet or the host page.
- A long-polling or SSE fallback. Today's polling is the fallback.

## Further Notes

- Suggested delivery order:
  1. The shared package, the realtime app, ticket signing with the `aud` change, and publishing from the API.
  2. Console.
  3. Checkout.

  The `aud` change must ship with ticket signing or before it, never after, because until then a Console ticket would pass as a login token.
- A Realtime Update may be lost, and that is accepted (ADR 0017): to a failed publish, to an instance restart, to a crash between commit and publish, or to a reconnect gap. The slow polling and the refetch on reconnect are what make that acceptable. They must not be removed as "redundant".
- A ticket is checked only when a socket connects. Revocation messages and the 1-hour lifetime are what keep an open socket honest (ADR 0018). A revocation message can also be lost, so the lifetime cap must stay.
