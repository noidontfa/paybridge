# The Console Assistant acts with the User's own session

The Console Assistant has no identity or Permissions of its own: every tool it calls reaches `/internal` with the asking User's access token, Organization and Mode, which the BFF forwards to a new `apps/console-agent` service through a second upstream, `/api/bff/assistant/*` (extending [ADR 0004](0004-console-reaches-api-only-through-its-bff.md)). [ADR 0013](0013-agents-set-up-test-mode-with-an-agent-kind-api-key.md) rejected handing a User's token to an agent because the token would leave PayBridge for developers' machines, need a stored refresh token there, and grant everything the User can do. None of that holds here: the token never leaves our servers, the service never stores or refreshes it (the BFF refreshes before each turn and each confirm; a 401 mid-turn ends the turn), and "everything the User can do" is exactly the boundary we want, so the Console Assistant never sees more than the person asking.

## Consequences

- Organization and Mode are fixed server-side when a conversation starts; no tool takes either as input, so the model has no way to ask for another scope. Changing Organization or Mode in the Console ends the conversation. A Super Admin's conversation is bound to one Organization too, never to "all Organizations".
- The Console Assistant has no write tools. It only produces a Proposed Change; the browser renders it as a card that re-reads the target's current state, locks itself when the target is no longer valid (a closed Review, a succeeded Webhook delivery), and on one click calls the existing `/internal` write route with the User's session through a dedicated BFF confirm route. Model output alone can never cause a change.
- The confirm route adds `x-via: console-assistant`, which the API records in a new nullable `via` column on status transitions and Webhook delivery attempts. The actor is still the User; a Super Admin's change still shows as done by the platform. The browser cannot set the header, because the BFF forwards only `content-type`, `accept` and `idempotency-key`.
- A deactivated User loses the Console Assistant when they lose the Console: within the 5-minute access token lifetime ([ADR 0008](0008-short-lived-jwt-with-db-checked-sensitive-writes.md)).
- Reads are not written to the audit trail, which records changes only; each conversation's tool calls are kept in its trace.
- Tools return Console Assistant views: never NextAction, Provider References or credentials, but with each status change's actor and note, which the User can see in the Console anyway. Free text from data (notes, Callback and delivery bodies) is marked as untrusted, and prompt-injection Eval Cases check the model ignores it; the real guards are the fixed scope and the absence of write tools.

## Considered Options

- **A new principal kind for the assistant** (rejected): its Permissions would have to be kept no wider than each User's, which is harder to guarantee than reusing the User's own.
- **An Agent-kind API Key** (rejected): Test Mode only, with a fixed Permission list.
- **The agent loop executes a confirmed write itself** (rejected): the confirm signal would have to be protected against forgery and replay, and the loop would hold write power that the browser path does not need.
