# An agent sets up Test Mode with an Agent-kind API Key, not a User's login

An AI agent, such as a coding assistant, sets up an Organization's Test Mode with an API Key of the Agent kind. An Organization Admin creates it; it is bound to one Organization and to Test Mode; its Permissions are a fixed list that PayBridge defines (Pricing Plans, Pricing Tables, Publishable Keys, Webhook Endpoints, and read-only Test Gateway status), which an Organization cannot widen; and it is checked in the database on every request, as any API Key is. We chose this over letting the agent use a User's access token, because that token is valid in Live (the Mode header is honoured for every User), it would make `/internal` reachable from developers' machines (contrary to [ADR 0004](0004-console-reaches-api-only-through-its-bff.md)), it would need a long-lived refresh token stored on those machines, and it would give the agent everything that User can do.

## Considered Options

- **The agent uses a User's access token** (rejected): reuses the existing login and needs no new credential, but Test Mode cannot be enforced, `/internal` must be reachable from laptops, and the agent gets all of the User's Permissions.
- **A separate credential type called Agent Key** (rejected): the cleanest separation, but it adds a glossary term and a second store for what is, in storage and checks, an API Key.
- **An Agent kind of API Key** (chosen): same storage, revocation and per-request checks as API Keys, with a fixed Permission list.

## Consequences

- Agent-kind keys are refused by the Payments API and by `/internal`. They reach only the agent-facing routes, which need a new authentication path in the principal resolver, and they always act in Test Mode.
- Agent keys cannot create API Keys, Users, or Gateway Connections, and cannot change Organizations. An agent never sees a gateway credential.
- The Permission list lives in code. Adding a Permission to Agent keys needs a new ADR, so the list is always reviewed.
- A Webhook Endpoint's signing secret is returned once to the agent, as the Console returns it, and never again.
- Human developers keep using their Organization Admin or Operator login in the Console. A Developer Role is not part of this decision.
