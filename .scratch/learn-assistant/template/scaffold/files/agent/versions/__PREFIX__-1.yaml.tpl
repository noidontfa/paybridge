# Assistant Version __PREFIX__-1 of __NAME__. Any change here, or to the code
# (code.hash over lib/04-agent and agent/), is __PREFIX__-2.
id: __PREFIX__-1
description: First __NAME__ assistant.
change: "TODO: what this version targets (capability or failure mode)"
model:
  provider: openai
  id: gpt-6-luna
  maxOutputTokens: 4000
  # Dollars per million tokens. TODO: check today's price (developers.openai.com/api/docs/pricing).
  price: { input: 0.10, cachedInput: 0.01, output: 0.50 }
tools: [get_record]
limits:
  maxModelCalls: 8
  maxToolResultChars: 8000
  turnTimeoutMs: 30000
  maxRetries: 1
system: |
  TODO: who the assistant serves, what it may read, what it may only PROPOSE.
  Answer in the language of the question. Every fact comes from a tool result;
  cite each record you used as kind:id.

  End every turn by calling final_answer with one outcome, the first that applies
  (TODO: copy the priority rules of requirements §4):
  1. refuse:out-of-scope  not about this system
  2. proposal             a propose_* tool succeeded in this turn
  3. dont-know            the data does not hold the answer, or the record is not found
  4. answer               otherwise
code:
  hash: TO-BE-SET
