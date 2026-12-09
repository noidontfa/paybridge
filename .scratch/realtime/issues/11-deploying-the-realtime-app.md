# 11: Deploying the realtime app

**Status:** done

**Blocked by:** 03 (The realtime app accepts ticketed sockets and fans out updates)

Spec: [../spec.md](../spec.md)

**What to build:** The realtime app can be deployed next to the API on its own host, scaled to 2+ instances behind the ingress, without sticky sessions. Console and checkout know where to find it in each environment.

- [x] The realtime app has its own host in the ingress and infrastructure, with WebSocket upgrades allowed and idle timeouts above the heartbeat interval.
- [x] Its environment is configured per environment: Redis URL, the API's JWKS URL, the origin allowlist (Console and checkout origins) and port.
- [x] It runs as 2+ instances without sticky sessions, and its health endpoint gates readiness.
- [x] Console and checkout have the realtime URL setting configured per environment.
- [x] The README or deployment docs describe how to run and configure it.

## Comments

**Setting names** (value: the socket URL, `ws://` or `wss://`, no path; empty or unset: skip realtime, only poll). Both are **runtime** settings of the app's server, never build-time and never `NEXT_PUBLIC_`.

| App | Variable | dev | prd |
| --- | --- | --- | --- |
| Console | `CONSOLE_REALTIME_URL` | `ws://localhost:9996` | `wss://realtime.paybridge.dev` |
| Checkout | `PAYBRIDGE_REALTIME_URL` | `ws://localhost:9996` | not deployed by this Terraform |

Pass the value as the `url` of `startRealtimeClient` (ticket 04); when empty, do not start a client.

For 05 (Console):
- Read it on the server at request time, for instance as `realtimeUrl` in `getEnvironment()` (`src/lib/environment.ts`, server-only), and hand only that value to the client from the root layout (already `force-dynamic`). Client code cannot read `process.env.CONSOLE_REALTIME_URL`.
- `.env.development` sets it, and Playwright runs `next dev`: mock mode must use the fake client whatever the URL says.
- `apps/console/Dockerfile` does not copy `packages/realtime` yet: add its manifest and source with the dependency, and add it to `transpilePackages`.

For 10 (checkout):
- Read it in `src/server/deployment.ts`, empty meaning none, and pass it from `app/checkout/page.tsx` and `app/return/page.tsx` as `apiUrl` is. Keep it out of `PublicConfig`, which the SDK on the host page is also given.
- Add its origin to `connect-src` in both `checkoutPagePolicy` and `returnPagePolicy` (`src/server/policies.ts`), or the browser blocks the socket.
- `apps/checkout/.env.development` (new) sets it for `next dev` only; a built app has none unless its environment does.
- Add `@paybridge/realtime` to `transpilePackages`.

Deployment:
- Not applied anywhere. Checked with `terraform validate` (dev, prd) and by building the image and running two containers on one Redis (both ready, both delivered, 1001 on stop). The Traefik ingress itself has not been run.
- The checkout app has no Dockerfile or Terraform, so its setting is only documented. `https://checkout.paybridge.dev` in prd's `realtime_allowed_origins` is a placeholder for wherever it is served. The API secret still sets no `CHECKOUT_APP_ORIGINS` (as before).
- As with the other images, Terraform rebuilds only when the Dockerfile changes.
- The heartbeat is ticket 08's; Traefik's idle timeout is set to 180 s, above its 30 s.
