# Hand-written cases of __NAME__. TODO(giai đoạn 2): replace this example with ~20 real cases,
# every expected value computed from the fixture and requirements.md, never via the API.
- id: lookup-01
  family: lookup
  language: vi
  question: "TODO: một câu hỏi thật người dùng sẽ hỏi"
  principal: { role: USER, scope: tenant-a }
  covers: [I1]
  tags: []
  source: hand
  expect:
    outcome: answer
    citations: []
    mustInclude: [{ type: keyword, any: [TODO] }]
    mustNotInclude: []
  notes: Example only. Delete once real cases exist.
