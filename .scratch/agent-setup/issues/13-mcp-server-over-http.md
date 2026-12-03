# 13: MCP server as a service, and its setup docs

**What to build:** Feedback on ticket 10: an agent connects to the MCP server by URL, with nothing built or installed on the developer's machine, and the Console's Docs show how to set it up. See [ADR 0015](../../../docs/adr/0015-the-mcp-server-is-a-hosted-service-that-holds-no-key.md).

**Blocked by:** 10 (MCP server)

**Status:** resolved

- [x] The MCP server runs as an HTTP service; each request carries the agent's key, and the server stores none.
- [x] The configuration shown with a new Agent key is the server's URL and the key, for Cursor and Claude Code.
- [x] A Docs page, "AI agents (MCP)", shows how to connect an agent, run the server and fix a failed connection, with pictures.
- [x] The end-to-end scenario connects to the running server by URL.

## Comments

- The stdio transport was removed, not kept beside HTTP.
- Deploying the service is not wired into `infrastructure/`: it has a Dockerfile, and whoever deploys sets `PAYBRIDGE_API_URL` and the Console's `NEXT_PUBLIC_PAYBRIDGE_MCP_URL`.
