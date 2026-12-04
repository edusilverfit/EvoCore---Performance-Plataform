# EvoCore AI

The authenticated natural-language chat is available at `POST /ai/chat`.

```json
{
  "messages": [
    { "role": "user", "content": "Quais alunos estão inadimplentes?" }
  ]
}
```

The response contains the assistant answer in `data.message`. Send the recent
conversation as `messages` to keep context; each request accepts up to 20
messages, each with at most 4,000 characters, and the final message must be from
the user. The server does not persist conversations.

The chat uses OpenAI Chat Completions with `gpt-4o-mini` by default. Configure
`OPENAI_API_KEY` in the backend environment; `OPENAI_MODEL` can override the
model. Never put the API key in frontend code or commit it.

The model may call only the existing read-only tools. Tool access is derived
from the authenticated user's role: administrators can use all five tools;
instructors can search active students and retrieve student evolution.
Financial and inactive-student data remain administrator-only. Tool arguments
are validated and executed by the backend, not by the browser.

When a tool is called, the minimum result needed to answer is sent to OpenAI.
This can include student names, payment status/amounts, and requested physical
assessment measurements. Email fields are removed before tool results are sent
to the provider. OpenAI request storage is disabled (`store: false`); requests
are still processed by the external provider. Do not send information that is
not needed for the question.

The chat accepts only user and assistant messages, limits each conversation
request, bounds tool calls and result size, and returns provider errors through
the global API error handler. Answers can be inaccurate; verify important
financial and assessment information in the application.

## Tool API

- `GET /ai/tools` returns tools available to the authenticated administrator or
  instructor, including input schemas.
- `POST /ai/tools/:toolName` executes a tool. Send its arguments in an `input`
  object.

```json
{
  "input": {
    "query": "Ana",
    "limit": 10
  }
}
```

Available tools: `searchStudent`, `listDelinquentStudents`,
`listInactiveStudents`, `getMonthlyRevenue`, and `getStudentEvolution`.
