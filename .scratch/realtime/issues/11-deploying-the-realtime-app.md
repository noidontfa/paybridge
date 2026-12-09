# 11: Deploying the realtime app

**Status:** ready-for-agent

**Blocked by:** 03 (The realtime app accepts ticketed sockets and fans out updates)

Spec: [../spec.md](../spec.md)

**What to build:** The realtime app can be deployed next to the API on its own host, scaled to 2+ instances behind the ingress, without sticky sessions. Console and checkout know where to find it in each environment.

- [ ] The realtime app has its own host in the ingress and infrastructure, with WebSocket upgrades allowed and idle timeouts above the heartbeat interval.
- [ ] Its environment is configured per environment: Redis URL, the API's JWKS URL, the origin allowlist (Console and checkout origins) and port.
- [ ] It runs as 2+ instances without sticky sessions, and its health endpoint gates readiness.
- [ ] Console and checkout have the realtime URL setting configured per environment.
- [ ] The README or deployment docs describe how to run and configure it.
