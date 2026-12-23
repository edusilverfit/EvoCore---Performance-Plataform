# Instructor registration tenant-isolation review

Status: **OPEN — independent review and security hardening required before merge.**

Branch reviewed: `fix/instructor-registration-tenant-isolation-main`
PR: #61

## Confirmed positive controls

- Public registration requires a gym slug and resolves it to a real gym before creating the request.
- Admin list, approve, reject, resend-invitation, and correct-email services scope request lookup/mutation by the authenticated tenant's gym ID.
- List fails closed when no gym context exists.
- Resend and email-correction additionally verify that the associated instructor belongs to the same gym.
- Approval creates the user, instructor, invitation, and request status transition in one database transaction; the final conditional update checks PENDING state and rolls back the transaction if another reviewer won the race.
- Reject uses a conditional update on PENDING and verifies exactly one row changed.
- Routes apply authentication and ADMIN authorization to all administrative operations; public create has a rate limiter.
- PostgreSQL HTTP integration tests demonstrate cross-gym list isolation and foreign-gym rejection.

## Finding 1 — unescaped user-controlled values in HTML email templates

The controller interpolates instructor `name` directly into HTML in approval, resend, and email-correction messages. The public registration validator trims the name but does not HTML-escape it or restrict it to a safe character set. An applicant can therefore submit markup that is later included in an administrative invitation email. This is an HTML injection risk in email clients.

Required fix:
- Escape HTML text values (at minimum `&`, `<`, `>`, `"`, and `'`) before interpolation, or use a templating library with automatic contextual escaping.
- Keep plain-text message values unescaped except for plain-text formatting as appropriate.
- Add tests with a name containing HTML metacharacters for all three email paths. Do not solve this by rejecting legitimate names containing punctuation or accented characters.

## Finding 2 — tenant-specific email actions need delivery-failure semantics

Approval, resend, and correct-email mutate database state before sending email from the controller. If the provider call fails, the request may already be APPROVED or its invitation token may already have been rotated, while the API reports an error and the instructor receives no message. This is not a cross-tenant leak, but it creates an operational recovery gap.

Required fix:
- Prefer a transactional outbox: persist a tenant-associated email event in the same database transaction as the invitation/status change, then deliver asynchronously with retries and idempotency.
- If an outbox is deferred, provide a reliable resend/recovery path and make the API response/error state explicit; test provider failure after commit.
- Never return the raw invitation token except through the intended one-time email flow.

## Finding 3 — public registration needs bounded input sizes and abuse coverage

The Zod schema enforces minimum lengths and email format but has no maximum length for name, email, or specialty. The public endpoint is rate-limited, but the rate-limit behavior and limits were not established by this focused source review.

Required fix:
- Add explicit maximum lengths aligned with database column sizes and email standards.
- Add tests for oversized fields, repeated submissions, and rate-limit responses.
- Ensure rate limiting is shared across application instances or otherwise backed by a suitable distributed store in production.

## Scope notes

- Legacy registration requests with `gymId = NULL` remain unassigned and are not listed in a tenant's admin queue. Do not attribute them to a gym without authoritative evidence and a reviewed remediation process.
- The current PostgreSQL integration test exercises list and reject paths; approve, resend, and email correction still need HTTP-level cross-gym tests, including no email side effect for a foreign request.
- Approval/rejection concurrency and unique-email races should be covered with database-backed tests, not only mocked unit tests.
- A green CI run does not replace independent review of the complete PR diff, migration, deployment behavior, and production rate-limit configuration.

## Release gate

Keep PR #61 unmerged until the HTML email escaping issue is fixed, operational email failure behavior is addressed or explicitly accepted with a recovery procedure, input bounds are added, and an independent reviewer approves the full diff and migration.

## Follow-up implementation — 2026-12-22

Implemented on this branch:
- Added contextual HTML escaping for instructor names in approval, resend, and email-correction invitation templates. The invitation URL is HTML-escaped before insertion into the href attribute; plain-text email bodies retain the original name and URL.
- Added explicit public registration limits: name 3–120 characters, email maximum 254 characters, specialty 2–120 characters; gym slug remains capped at 80 characters.
- Added validator tests for normalization, oversized name/email/specialty, and valid accented/punctuated names.

Not yet verified:
- No CI workflow run had been created for the latest commit at the time of this update. The Vercel status was pending; this is not evidence that the backend tests passed.
- Controller-level tests proving HTML escaping for all three email actions are still required.
- The transactional outbox/retry design is not implemented. Provider failure after the database commit can still leave an approved/rotated invitation without successful delivery. A recovery procedure or outbox remains a release gate.
- The public registration limiter is backed by PostgreSQL atomic buckets, so it is shared across application instances using the same database. Its configured public-registration limit is five requests per IP per hour; production proxy/IP configuration still needs verification.

The PR must remain unmerged until the pending CI, controller-level email tests, and email delivery recovery/outbox gate are addressed and independently reviewed.
