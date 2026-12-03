# The MCP server is a hosted service that holds no key

PayBridge runs the MCP server (`apps/mcp-server`) as a service of its own, spoken to over Streamable HTTP at `/mcp`. A developer's agent is configured with that address and an Agent key ([ADR 0013](0013-agents-set-up-test-mode-with-an-agent-kind-api-key.md)), sent as `Authorization: Bearer`. The server keeps no key and no session: each request's key is passed to the agent routes of the API for that request, and nowhere else. The first version ran over stdio from a file the developer built from this repository; it was replaced because connecting an agent should need no copy of the repository, no build and no particular Node.js version.

## Considered Options

- **A local process built from the repository** (the first version, replaced): the key stays on the developer's machine, but every developer needs the repository, a build after each update and Node.js 26.
- **A package published to a registry**: no build, but a release process and a public package to maintain, and developers still run it.
- **An endpoint inside the API** (rejected): one less service, but the MCP protocol and its dependency would live in the payments API.
- **A service of its own** (chosen): nothing to install, updated with PayBridge, and it reaches the API only through the same routes any agent uses.

## Consequences

- Agent keys travel to the MCP server on every request, so it is served over HTTPS and its logs hold no header.
- The server does not authenticate: the API does, on each tool call. A revoked or expired key can still connect and list tools, and every tool then answers the API's refusal.
- Requests carrying an `Origin` header are refused: agents' hosts are not web pages.
- It is one more thing to deploy, with its public address given to the Console as `NEXT_PUBLIC_PAYBRIDGE_MCP_URL`.

The protocol is served by the official MCP TypeScript SDK, v2 (`createMcpHandler` from `@modelcontextprotocol/server`), which answers both 2026-07-28 clients and 2025-era ones without a session. The server's own code is the tools, the call to the API, and reading the Agent key from the request.
