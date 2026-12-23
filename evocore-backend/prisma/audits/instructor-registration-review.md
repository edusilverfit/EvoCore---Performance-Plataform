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


## Follow-up implementation — 2026-12-22 (second pass)

Additional changes on this branch:
- Added controller-level unit tests for approval, resend, and email-correction templates. The tests assert that HTML-escaped names are used in HTML, raw names remain in the plain-text body, and invitation links are present in the expected href.
- The tests exposed a remaining inconsistency during review: the email-correction template computed an escaped invitation URL but still interpolated the unescaped URL in its href. The template now uses the escaped value, matching the other two paths.

Verification status:
- These tests and the href correction have been committed, but have **not** been executed in this environment. The GitHub Actions workflow list for the latest test commit was empty and the Vercel status was pending when checked. Do not treat either as a passing test result.
- No transactional outbox or durable retry worker has been added. The current request handlers still commit invitation state before calling Resend; provider failure remains an operational recovery gap and a merge blocker.
- A transactional outbox is deliberately not improvised with plaintext invitation tokens in a database payload or logs. A production-safe implementation needs a defined secret-management/encryption strategy, a durable worker/retry mechanism, delivery idempotency, expiry handling, and operational visibility.

Release gate remains: do not merge until the delivery recovery design is implemented and tested, CI is green for the current head, and an independent reviewer approves the full diff.


## CI recheck — 2026-12-22

The latest PR #61 head `f8d07d504ce2713aa783536b25cba4debd949362` was rechecked after the controller tests were committed:
- GitHub Actions `EvoCore CI`: completed successfully (run 1012).
- GitHub Actions `EvoCore Frontend`: completed successfully (run 267).
- Vercel status: success.
- No independent pull-request review was present.

The controller-level escaping tests are therefore covered by the successful CI run for this exact head. The transactional email outbox / durable delivery recovery gap remains unresolved and is still a release blocker. Passing CI does not waive that operational requirement.


## CI and delivery-architecture recheck — 2026-12-22

Latest head reviewed: `5549bcd4536c71f8680271fe01a544554e3d6955`.

Current verification:
- GitHub Actions `EvoCore CI`: completed successfully (run 1016).
- GitHub Actions `EvoCore Frontend`: completed successfully (run 268).
- Vercel status: success.
- No independent PR review submissions are present.
- PR remains open and mergeable; mergeability is not approval.

Second-pass inspection of the actual delivery path confirms the recovery gap:
- `approveInstructorRegistrationRequest` commits user, instructor, invitation hash, and APPROVED status in one transaction, then returns the raw token to the controller.
- `resendInstructorInvitation` rotates the invitation hash/expiry with an upsert before returning the raw token.
- `correctApprovedInstructorEmail` commits the user email, request email, and invitation rotation in a transaction before returning the raw token.
- In all three paths, the controller calls `EmailService.send` only after the database operation has committed. A Resend error therefore leaves a valid state transition with no guaranteed delivery.
- `EmailService` currently has no persisted queue, provider idempotency key, or durable retry contract.
- The backend starts existing in-process backup and recurring-billing schedulers from `server.ts`; these are not a durable email worker and their process-local running flags do not coordinate multiple replicas.

Security/implementation constraints for the outbox:
1. The raw invitation token must not be stored in plaintext in a database row, queue payload, log, or error record. The invitation table stores only SHA-256 token hashes, which is appropriate for verification.
2. An outbox payload containing the invitation URL must be authenticated-encrypted with a dedicated key from the deployment secret manager. Reusing the backup encryption key is not acceptable key separation.
3. The outbox row must be inserted in the same Prisma transaction as the corresponding invitation/status/email-address mutation. This requires moving message composition/queueing into transaction-aware service boundaries; adding an outbox after the current service returns would preserve the failure window.
4. Delivery needs cross-replica claiming/leases (for example, PostgreSQL `FOR UPDATE SKIP LOCKED`), bounded exponential retry, expiry handling, attempt/error metadata with secrets redacted, and a stable event idempotency key. Provider idempotency support/semantics must be verified against the installed Resend SDK/API before claiming exactly-once delivery.
5. The worker must be independently runnable and observable, and must not depend on a single API process remaining alive.

No partial outbox has been introduced: the repository currently has no dedicated email encryption key, email outbox table, or durable worker. Until those prerequisites and their deployment configuration are implemented and tested, this remains a release blocker. Do not merge or deploy this PR to production on the basis of green CI alone.


## Latest head verification — 2026-12-23

Latest head: `cca9b30998fe4682a24ea9a6d49be197f61fd583`.
- GitHub Actions `EvoCore CI`: completed successfully (run 1018).
- GitHub Actions `EvoCore Frontend`: completed successfully (run 269).
- Vercel: success.
- The PR is currently reported mergeable by GitHub, but no independent review submission exists.
- This green check set validates the latest documentation-only update; it does not close the transactional email delivery blocker described above.
- Keep PR #61 open and do not merge until durable email recovery is implemented and independently reviewed.
