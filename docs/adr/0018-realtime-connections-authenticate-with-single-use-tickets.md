# Realtime connections authenticate with single-use tickets that the API signs

A browser opening a socket to `apps/realtime` first sends a connection ticket: a JWT that `identity` signs with its ES256 key (ADR 0008), with `aud: "realtime"`, a single-use id, and a 60-second expiry. The Console's BFF gets a ticket for its User. Checkout gets one with the Payment it reads. The realtime app checks the ticket against the published JWKS, marks its id used in Redis, and joins the socket to the rooms the ticket names: the Organization and Mode for a User, the Payment for a Customer. The socket keeps those rooms for its whole life. So the API alone decides who may listen, and the realtime app never calls the API or reads a database to find out.

## Considered Options

- **The realtime app asks the API at connect** (rejected): no one could connect while the API is down, and every reconnect storm would land on the API. It would also need the Console's host-only login cookie, so the realtime app would have to sit under the Console's and the checkout app's hosts, the client would have to refresh the 5-minute access token before connecting, and the 7-day refresh cookie (`Path=/`) would reach the realtime app.
- **Hand the login token to the browser** (rejected): it breaks ADR 0008's rule that the browser never reads a token, and Customers have no login token.

## Consequences

- Login tokens carry `aud: "api"`, and the API refuses any token whose `aud` is present and is not `"api"`, because the same key signs both kinds of token. Without that check a Console ticket would pass as a 60-second login token. A later change can make `aud: "api"` mandatory once tokens without it have expired.
- The ticket goes in the first message, never in the URL, so it does not reach access logs. Sockets that do not authenticate within 5 seconds are closed. Only the Console's and checkout's origins may connect.
- A ticket is checked once, so open sockets are kept honest in other ways: `identity` publishes a revocation through Redis when it revokes a User's or an Organization's refresh tokens, and the realtime app closes the matching sockets. Every socket also ends after 1 hour.
- Switching Mode, or a Super Admin switching Organization, means a new ticket and a new socket, never a room change on a live one.
