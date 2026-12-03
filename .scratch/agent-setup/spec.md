Status: resolved

# Spec: Agent Setup

Source: grilling session on 2026-12-02. Vocabulary follows [GLOSSARY.md](../../GLOSSARY.md): this spec adds no new terms; an agent credential is an API Key of the Agent kind. Architecture: [ADR 0013](../../docs/adr/0013-agents-set-up-test-mode-with-an-agent-kind-api-key.md) (Agent-kind API Key, not a User's login), [ADR 0014](../../docs/adr/0014-agent-changes-are-recorded-under-the-agent-key-and-its-creator.md) (changes recorded under the key and its creator). Builds on [Test Mode](../test-mode/spec.md) (Mode on keys, scopes and rows), [ADR 0011](../../docs/adr/0011-mode-is-a-second-scope-inside-an-organization.md), [ADR 0008](../../docs/adr/0008-short-lived-jwt-with-db-checked-sensitive-writes.md) and [ADR 0004](../../docs/adr/0004-console-reaches-api-only-through-its-bff.md).

## Problem Statement

An Organization that wants to sell a Pricing Plan on its website must set up several things in the Console first: a Pricing Plan, a Pricing Table, a Publishable Key with the site's origins, a Webhook Endpoint, and the Embedded Checkout snippet. A developer who works with an AI coding agent cannot ask that agent to do this, because the agent has no credential it is allowed to use. Using the developer's own login would give the agent access to Live data, to API Keys, to users and to gateway credentials, and would expose operator routes to the developer's laptop. Setup in the Console is also a sequence of screens that the developer has to click through for every new site or test.

## Solution

An Organization Admin creates an Agent-kind API Key in the Console for Test Mode. The key's Permissions are a fixed list that PayBridge defines and the Organization cannot widen. A developer gives the key to an AI agent through an MCP server that PayBridge provides, and the agent can then set up Test Mode: Pricing Plans, Pricing Tables, Publishable Keys, Webhook Endpoints and the Embedded Checkout snippet. It cannot touch Live, API Keys, users, gateway credentials or Organization settings. Every change the agent makes is applied at once, is visible in the Console, and is recorded under the key's label and the User who created it. The Console shows the agent's changes like any other change, so the Organization Admin can review them afterwards. The agent can also read Payments, Refunds, Reviews and Webhook deliveries in Test Mode, so that it can check a test result and see a Payment that needs attention.

The first scenario this must support: a developer asks their agent in Cursor to "add a $10 Pro plan to my site". The agent creates a Test Pricing Plan, puts it in a Test Pricing Table, creates a Test Publishable Key for `localhost`, creates a Webhook Endpoint, and returns the snippet to paste into the page. The developer then pays with the Test Gateway and sees the Payment in the Console.

## User Stories

1. As an Organization Admin, I want to create an Agent-kind API Key for Test Mode, so that my developer's AI agent can set up my test shop without my login.
2. As an Organization Admin, I want to give the Agent key a label, so that I can tell which agent made which change.
3. As an Organization Admin, I want the key's full value shown to me once with a copy button, so that I can paste it into the agent's setup and it is never shown again.
4. As an Organization Admin, I want to see the Permissions an Agent key has before I create it, so that I know what it can and cannot do.
5. As an Organization Admin, I want the Agent key creation screen to offer only Test Mode, so that I cannot create an Agent key that can reach Live.
6. As an Organization Admin, I want to see every Agent key with its label, the User who created it, and when it was last used, so that I can spot keys I no longer need.
7. As an Organization Admin, I want to revoke an Agent key at once, so that the agent loses access as soon as I revoke it.
8. As an Organization Admin, I want a revoked Agent key to stop working on the next request, so that revocation is not delayed by a cache or a token's lifetime.
9. As an Organization Admin, I want Agent keys to stop working when my Organization is suspended, so that a Super Admin's suspension applies to agents too.
10. As an Organization Admin, I want an Agent key to be unable to create or change API Keys, so that an agent cannot give itself more access.
11. As an Organization Admin, I want an Agent key to be unable to create or change users or invitations, so that an agent cannot add people to my Organization.
12. As an Organization Admin, I want an Agent key to be unable to read or change gateway credentials, so that my PaymentGateway secrets never reach an agent.
13. As an Organization Admin, I want an Agent key to be unable to copy anything to Live, so that going Live stays a human step in the Console.
14. As an Organization Admin, I want an Agent key to be unable to delete Test data, so that an agent cannot remove what I have built.
15. As an Organization Admin, I want the API Keys list to show each key's kind (Payments or Agent), so that I can tell them apart.
16. As an Organization Admin, I want the Console to show every change an agent made, with the agent's label and my name as the creator, so that I can review what the agent did.
17. As an Organization Admin, I want the Console to show "Agent *label* (created by *name*)" wherever it shows who made a change, so that I can read the audit trail without decoding ids.
18. As an Organization Admin, I want changes made by a Super Admin to keep showing as made by the platform, so that the audit trail stays consistent across both kinds of change.
19. As a developer, I want to connect an AI agent to PayBridge with one MCP configuration, so that the agent can use PayBridge tools without any code from me.
20. As a developer, I want the MCP server to list only the setup tools, so that my agent is not offered operations it cannot perform.
21. As a developer, I want my agent to create a Test Pricing Plan with a name, a description, an Amount and the features to show Customers, so that the plan is ready to sell.
22. As a developer, I want my agent to update a Test Pricing Plan's name, description, features and Amount, so that I can change my mind without using the Console.
23. As a developer, I want my agent to archive a Test Pricing Plan that has Payments, instead of deleting it, so that existing Payments keep their history.
24. As a developer, I want my agent to create a Test Pricing Table from one to three Pricing Plans and mark one as recommended, so that the table shows my Customers the choice I intend.
25. As a developer, I want my agent to change a Test Pricing Table's Pricing Plans, so that every page embedding it shows the change.
26. As a developer, I want my agent to create a Test Publishable Key with the origins my site runs on, so that the Embedded Checkout works on my page.
27. As a developer, I want my agent to allow `http://localhost` and `http://127.0.0.1` origins on any port for a Test Publishable Key, so that I can test on my own machine.
28. As a developer, I want my agent to refuse a Publishable Key with no origins, so that I do not create a key that works nowhere.
29. As a developer, I want my agent to revoke a Test Publishable Key I no longer use, so that old keys stop working.
30. As a developer, I want my agent to return the Embedded Checkout snippet for a Test Pricing Table and a Test Publishable Key, so that I can paste it into my page.
31. As a developer, I want the snippet to say which Mode it is in, so that I can see that it is a Test snippet before I publish it.
32. As a developer, I want my agent to create a Test Webhook Endpoint with the URL of my system and the kinds of Payment Event I want, so that my system is told about Payments.
33. As a developer, I want my agent to receive the Webhook Endpoint's signing secret once, so that it can write the code that verifies Webhooks in my project.
34. As a developer, I want my agent to be unable to read a Webhook Endpoint's signing secret after it has been returned once, so that the secret does not leak later.
35. As a developer, I want my agent to list my Test Pricing Plans, Pricing Tables, Publishable Keys and Webhook Endpoints, so that it can see what already exists before it creates more.
36. As a developer, I want my agent to check which setup steps are done and which are missing, so that it can tell me what to do next.
37. As a developer, I want my agent to say clearly when a step needs me in the Console (for example, going Live, or creating a Gateway Connection), so that it does not try and fail.
38. As a developer, I want my agent to tell me when an operation is refused because of its Permissions, with a message I can understand, so that I know it is not a bug in my setup.
39. As a developer, I want the agent to act in Test Mode only, so that a setup from an agent never creates or changes Live data.
40. As a developer, I want my agent's changes to take effect immediately, so that I can test the change straight away.
41. As a developer, I want my agent to give the Pricing Plan, Pricing Table and Publishable Key it creates a clear name, so that I can find them in the Console afterwards.
42. As a developer, I want my agent to use the same error codes as the rest of the PayBridge API, so that its behaviour matches the Console and the Swagger reference.
43. As a developer, I want the agent to be unable to call the Payments API, the operator routes or the checkout routes with its key, so that the key does only what setup needs.
44. As a developer, I want the Quickstart in the Console to show how to create an Agent key and connect an agent, so that I know this path exists.
45. As a Super Admin, I want Agent keys to be counted in the Organization's view with their kind, so that I can see how each Organization is set up.
46. As an Operator, I want to see the changes an agent made in the Console, with the agent's label, so that I can understand a Payment's setup when I investigate it.
47. As an Operator, I want to be unable to create or revoke Agent keys, so that agent access stays an Organization Admin's decision.
48. As an Organization Admin, I want the agent's changes to be recorded without changing any rows of data that existed before, so that existing audit history keeps its meaning.
49. As a developer, I want my agent to read the Payments made in Test Mode, so that it can check that a test Payment worked.
50. As a developer, I want my agent to read the Webhook deliveries in Test Mode, so that it can check that my system was told about a Payment.
51. As an Organization Admin, I want an Agent-kind API Key to stop working 90 days after I create it, so that an old key does not stay active without my knowledge.
52. As an Organization Admin, I want the Console to show the expiry date of each Agent key, so that I can see when a key stops working.
53. As a developer, I want my agent to read the Reviews in Test Mode, so that it can tell me which Payment needs attention and why.
54. As an Organization Admin, I want an Agent key to be unable to resolve a Review, so that a person decides how a Review closes.
55. As a developer, I want my agent to read the Refunds made in Test Mode, so that it can confirm a test Refund worked.
56. As an Organization Admin, I want an Agent key to be unable to create a Refund, so that money is never returned through an agent.

## Implementation Decisions

### API Key kind

- An API Key gains a kind: Payments (the existing key, created as Payments) or Agent. The kind is stored on the key and is not shown in its prefix. An Agent key uses the Test prefix, since it is always in Test Mode.
- Only an Organization Admin can create or revoke an Agent key, and only for Test Mode. The creation screen offers no Mode choice.
- An Agent key's Permissions come from a fixed list in code, defined by PayBridge. The list is: view and manage Pricing Plans and Pricing Tables, manage Publishable Keys, manage Webhook Endpoints, view Payments (which also lets the agent read Refunds and Reviews, as the Console does today), view Webhook deliveries, and read the Test Gateway Connection's status through a new read-only Permission. The agent does not get resolving Reviews, which needs its own Permission. Every item applies to Test Mode only. An Organization Admin cannot add to or remove from it.
- An Agent key is checked in the database on every request, as API Keys are today, so a revocation or a suspended Organization takes effect on the next request.
- An Agent key expires 90 days after it is created, unless it is revoked first. The Console shows the expiry date in the key list. An expired key is refused on the next request, as a revoked key is.
- An Agent key is accepted only by the agent-facing surface below. The Payments API, the operator routes and the checkout routes refuse it as they refuse any unknown key.
- Listing and revoking follow the existing API Key behaviour. Creating returns the full key once, and only the label, kind, creator and last-used time are shown afterwards.

### Agent-facing surface

- A new route group, authenticated only by an Agent key. The Organization and Mode come from the key; nothing in a request can change them.
- The operations are: create, list, update and archive Test Pricing Plans; create, list, update and delete Test Pricing Tables; create, list and revoke Test Publishable Keys with their allowed origins; create, list and delete Test Webhook Endpoints; read the Embedded Checkout snippet for a Pricing Table and a Publishable Key; read the setup status; and read Payments, Refunds, Reviews and Webhook deliveries. The agent cannot create or change a Refund.
- Each operation reuses the existing use case for the same change. The new surface adds no business rules of its own, so the Console and the agent cannot disagree about what is allowed.
- The signing secret of a Webhook Endpoint is returned only in the response to the create call, as the Console returns it. Reads never return it.
- Copy to Live, Live operations, API Keys, users, invitations, gateway credentials and Organization settings are not exposed.
- Errors use the existing error codes and messages, with the Permission refusal described in plain words.

### MCP server

- A new package in the monorepo provides an MCP server, run by PayBridge as a service over HTTP ([ADR 0015](../../docs/adr/0015-the-mcp-server-is-a-hosted-service-that-holds-no-key.md)). It is configured with the API's base address; an agent is configured with the server's address and one Agent key.
- Its tools map one-to-one to the agent-facing operations. It has no tool for anything outside that list. Tool descriptions are written for an AI agent: what the tool does, what it refuses, and that it acts in Test Mode.
- The server does not store the key or send it anywhere except the API.

### Audit

- The shared Actor shape, used by every module's audit columns, becomes either a User with a Role (as today) or an Agent key with its label and the User who created it.
- Each module's existing created-by and updated-by columns store the Agent key's id, its label and the creator's id. This is an additive migration; existing rows keep their values and are not backfilled.
- The Console shows the Actor as "Agent *label* (created by *name*)". A Super Admin's change continues to show as made by the platform.

### Console

- The API Keys page gains a "Create Agent key" flow, available only to Organization Admins and only in Test Mode. It shows the fixed Permissions, asks for a label, and shows the key once with copy and a ready-to-paste MCP configuration.
- The API Keys list shows each key's kind and creator.
- Changes made by agents appear in the same places as other changes, with the Actor shown as above.

### Schema

- The API Key table gains a kind column with values Payments and Agent; existing keys are Payments.
- The audit columns of Pricing Plans, Pricing Tables, Publishable Keys and Webhook Endpoints can hold an Agent key's id and label in addition to a User's id. Additive only.

### Ordering and dependencies

- This spec depends on the Test Mode spec: keys and scopes already carry a Mode, so an Agent key is a Test key with a kind.
- The Actor change touches every module's audit columns, so it is built before the agent-facing operations, which write those columns.

## Testing Decisions

- The primary seam is the agent-facing HTTP surface. Tests call it through the running API against a real database, as the existing integration tests do (`pnpm test:int` in `apps/api`, needs `pnpm docker:up`). This is the one seam: the MCP server's tools are tested against it, and the Console screens are tested through the Console's existing end-to-end tests.
- Behaviour, not internals: tests assert on what an agent key can and cannot do, what is stored, and what the Console shows. They do not assert on which use case ran.
- Prior art: `test/identity/api-keys.int-spec.ts` (key lifecycle), `test/identity/key-modes.int-spec.ts` (key Mode), `test/identity/permissions.int-spec.ts` (refused operations), `test/checkout/pricing-plans.int-spec.ts` and `pricing-tables.int-spec.ts` (catalogue operations), `test/identity/publishable-keys.int-spec.ts` (origins), and the isolation test extended by the Test Mode spec.
- An agent key is tested for: each allowed operation succeeds in Test Mode; each refused operation (API Keys, users, gateway credentials, Live, Copy to Live, Delete Test data) fails with the plain-language refusal; a key cannot call the Payments API, operator routes or checkout routes; a revoked or expired key fails on the next request; reads of Payments, Refunds, Reviews and Webhook deliveries return only the key's own Organization and Test Mode; a Review cannot be resolved by an agent; a suspended Organization's agent key fails; the signing secret is returned once and never again; created rows carry the agent's Actor.
- The isolation test is extended so that every agent-facing operation filters by Organization and Mode, as the Test Mode spec requires.
- The MCP server has a contract test: its tool list matches the agent-facing operations exactly, and no tool name or description refers to a refused operation.
- A Console end-to-end test covers creating an Agent key, seeing its Permissions, copying the key once, and seeing an agent's change in the audit view.

## Out of Scope

- Live: agent keys in Live, copying to Live by an agent, or any Live operation.
- A Developer Role or a human developer login restricted to Test Mode (see ADR 0013).
- Approval steps: every agent change takes effect at once. Approval may be added later for Live if it is ever allowed.
- Agent-driven Organization onboarding, Super Admin onboarding, and inviting users.
- Creating API Keys, users or Gateway Connections, or entering gateway credentials, through an agent.
- Resolving Reviews through an agent. Only a person resolves a Review, or the automatic re-query closes it.
- Subscriptions or any Pricing Plan that is not paid once.
- Custom Permission lists for Agent keys.

## Further Notes

Decided in review:

- Test seam: one seam, the agent-facing HTTP surface. Confirmed.
- Gateway status: a new read-only Permission for Agent-kind API Keys only.
- Key expiry: 90 days after creation, unless revoked first.
- Rate limit: the existing per-key limits apply.
- Reading Payments, Refunds, Reviews and Webhook deliveries: allowed, read-only, Test Mode only. Resolving Reviews and creating Refunds are not allowed.

Still open while implementing (none changes the decisions above):

1. The name of the new read-only Permission for gateway status. It is chosen when it is added to the code.
2. The MCP tool names and descriptions. Decided during implementation, checked by the contract test.
3. The exact Refund read. Today the Console shows Refunds inside a Payment's detail, under the Payments view Permission, and has no separate Refund list. The agent reads Refunds the same way. The response is confirmed when the code is built.

## Comments

Implemented on `feat/agent-setup-impl` (tickets 01 to 12, plus code review fixes). Where the result differs from the text above:

- Refunds (story 55, open item 3): the code has no Refund read, so the agent has none. Ticket 08 keeps that box unticked.
- The "$10 Pro plan" scenario uses a VND amount: Pricing Plans are VND only.
- "The existing per-key limits apply": there is no per-API-Key rate limit, and none was added.
- Creating and revoking Agent keys follows the `api-keys:manage` Permission, so a Super Admin can as well as an Organization Admin.
- Story 16 is only partly met: no screen attributes the deletion of a Pricing Table or Webhook Endpoint, and a later edit by a User replaces the agent as last writer.
- Story 19: met by ticket 13. The developer gives the agent a URL and a key. Deploying the MCP service is not yet part of `infrastructure/`.
- Ticket 12: the end-to-end test reads the API routes behind the Console screens; it does not drive the Console UI.
- Delete all Test data does not exist yet, so there is nothing for an agent to be refused beyond having no route.
