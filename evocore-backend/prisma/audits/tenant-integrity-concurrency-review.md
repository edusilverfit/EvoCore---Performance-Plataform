# Tenant integrity migration: concurrency review

Status: **OPEN — do not treat the current trigger set as a complete concurrency-safe tenant boundary.**

Reviewed migrations:
- `20261222170000_enforce_tenant_relationship_integrity`
- `20261222180000_prevent_tenant_reassignment`

## Finding 1 — check-then-write race in relationship triggers

The integrity trigger reads parent rows with ordinary `SELECT` statements. It does not lock the referenced student, plan, enrollment, instructor, workout, or exercise row while validating the relationship.

A possible interleaving under PostgreSQL READ COMMITTED is:

1. Transaction A begins inserting a child row (for example, an enrollment) and its BEFORE trigger reads the student's current gym.
2. Transaction B concurrently changes that student's `gymId`. The reassignment trigger checks for existing children, but the new child row is not committed/visible to that check.
3. Both transactions commit, leaving a child whose `gymId` no longer matches its parent.

The reverse ordering can also matter: a parent reassignment may be in progress while a child trigger validates the old parent state. The current child-side reads do not establish a serialization protocol with parent reassignment.

The same class of race must be considered for:
- enrollment ↔ student and membership plan;
- payment ↔ student and enrollment;
- attendance ↔ student;
- workout/assessment/appointment ↔ student and instructor;
- workout session ↔ workout;
- exercise performance ↔ exercise/workout.

## Partial remediation added — 2026-12-22

Migration `20261222190000_add_composite_tenant_foreign_keys` adds declarative
composite foreign keys for the relationships whose child records already carry
`gymId`:

- enrollment → student and membership plan;
- payment → student and optional enrollment/student pair;
- attendance → student.

The migration creates matching unique parent indexes and adds the foreign keys
as `NOT VALID`. PostgreSQL enforces these constraints for new writes while
allowing historical rows to be inspected and remediated before validation.
A trigger rejects NULL `gymId` on new or relationship-changing writes for
these three child tables, preventing MATCH SIMPLE from bypassing the composite
foreign keys.

This is a partial reduction of the race surface, not completion of the tenant
integrity design. Workout, assessment, appointment, workout-session, and
exercise-performance relationships still need a declarative tenant key or a
proven shared serialization protocol. The migration has not yet been executed
against PostgreSQL 16 in this workflow; syntax, lock behavior, migration order,
and integration tests remain release gates. Do not validate the constraints
until the preflight output has been reviewed and legacy violations remediated.

## Required remediation before merge

Do not patch this with an untested `FOR SHARE` or `FOR UPDATE` added to one query. Design one consistent lock protocol that is acquired by both sides of every relationship mutation, in deterministic order, and prove it with two-connection PostgreSQL integration tests.

Preferred options to evaluate:
1. Composite foreign keys backed by unique parent keys, where the data model can represent the tenant key on both sides. This moves enforcement into PostgreSQL declarative constraints and avoids application-level check-then-write gaps.
2. A shared per-parent serialization lock acquired by every child insert/update and every parent tenant reassignment. Verify lock acquisition order and transaction isolation semantics. Advisory locks are viable only if every write path participates and keys are stable.
3. Row-lock-based protocol only after proving the precise PostgreSQL lock modes conflict with the relevant parent updates and that trigger queries observe the correct committed state after waiting.

For each relationship, tests must orchestrate two independent database connections and explicit barriers (not sleeps):
- child transaction validates and pauses before commit; parent reassignment attempts concurrently;
- parent reassignment holds its serialization point; child insert attempts concurrently;
- assert that one transaction blocks and then fails or succeeds consistently, and that no invalid committed state is possible.

## Additional observations

- The reassignment guard only checks selected child tables. Any new relationship added later must be included in the same protocol.
- `gymId` remains nullable on several legacy models. `IS DISTINCT FROM` rejects NULL-vs-non-NULL mismatches, but matching NULL parent/child values can pass. Decide explicitly whether legacy NULL relationships are permitted for new writes; if not, reject NULL tenant IDs in write triggers and plan a staged NOT NULL migration only after the read-only preflight and data remediation.
- The preflight SQL in this directory is read-only and reports known historical inconsistencies. It does not establish that the database is clean until it has been executed against a representative database and its output reviewed.
- Do not auto-repair records: gym ownership must be resolved from authoritative business records.

## Release gate

Keep this PR unmerged and do not deploy these migrations to production until:
- the locking/constraint design is implemented;
- concurrency integration tests pass on PostgreSQL 16;
- preflight results are reviewed;
- an independent reviewer approves the migrations.


## Concrete next-step design for the remaining relationships

The remaining five relationships cannot be protected by the existing trigger reads alone.
The schema currently has no tenant key on `workouts`, `physical_assessments`,
or `assessment_appointments`; `workout_sessions` carries both
`workoutId` and `studentId`, and `exercise_performances` carries both
`exerciseId` and `studentId`. The latter two can be protected with composite
keys only after the upstream workout/exercise ownership is itself declarative.

Recommended staged implementation (do not collapse into one production migration):

1. Add nullable `gymId` columns to `workouts`, `physical_assessments`,
   and `assessment_appointments`. Backfill only where the student and
   instructor both resolve to the same non-NULL gym. Leave ambiguous rows
   untouched and report them through preflight.
2. Add unique parent keys `(id, studentId, gymId)` on workouts and
   `(id, gymId)` on students/instructors as needed. Add composite FKs:
   - workout `(studentId,gymId)` → student `(id,gymId)`;
   - workout `(instructorId,gymId)` → instructor `(id,gymId)`;
   - assessment and appointment to both student and instructor by
     `(foreignId,gymId)`;
   - workout_session `(workoutId,studentId)` → workout
     `(id,studentId)`, plus `(studentId,gymId)` → student
     `(id,gymId)` after adding `gymId` to workout_sessions;
   - exercise_performance to exercise/workout/student using a tenant-bearing
     key propagated from workout, or a direct `workoutId`/ `gymId` key
     added only if the data model and application writes can populate it
     consistently.
3. Keep new constraints `NOT VALID` during rollout. Deploy application code
   that always writes the tenant key before enabling strict NOT NULL behavior.
   Run the read-only preflight on a production-like snapshot, resolve ambiguous
   ownership from authoritative records, then validate constraints in a
   separately scheduled migration.
4. Add database integration tests for cross-gym, missing-parent, NULL-tenant,
   and reassignment cases. For concurrency, use two separately instantiated
   Prisma clients and explicit barriers; assert distinct PostgreSQL backend
   PIDs before orchestrating both transaction orders. Never use timed sleeps
   as synchronization.
5. Add indexes supporting every composite FK before constraint creation and
   review lock duration/table size on PostgreSQL 16. Use a short
   `lock_timeout`/statement timeout in deployment tooling and retry only
   after confirming the migration is safe to retry.

Important: PostgreSQL composite FK enforcement is the serialization mechanism
for these parent-key changes; do not add ad hoc row locks to the current
trigger queries as a substitute. Confirm exact FK column sets against the
generated Prisma schema and all create/update service paths before writing
the migration. The proposed keys above are a design direction, not executable
SQL and not proof that all application write paths have been updated.


## Independent reviewer checklist

The reviewer should be someone other than the PR author, with practical PostgreSQL
and Prisma migration experience. Ask them to inspect the complete PR diff, not
only this document, and record a formal GitHub review.

Review must explicitly answer:

- Are all composite FK column orders and referenced unique keys correct for the
  actual Prisma schema and PostgreSQL types?
- Do nullable columns, especially optional `enrollmentId`, produce the intended
  MATCH SIMPLE behavior without allowing tenant-key bypasses?
- Do the BEFORE triggers cover every insert/update path and reject missing or
  unassigned parents as intended?
- Can any parent tenant reassignment race with a child insert/update on each
  remaining relationship?
- Are the migrations safe to deploy on the expected table sizes, with indexes,
  lock acquisition, lock timeout, and rollback/retry behavior considered?
- Does the preflight detect missing parents, NULL tenant IDs, and all cross-gym
  combinations for every constrained relationship?
- Are historical rows intentionally preserved until an owner can resolve
  ambiguous gym ownership, and is validation staged separately?
- Do PostgreSQL 16 integration tests prove both transaction orderings with
  separate backend PIDs and deterministic barriers?
- Do all application services populate the tenant key consistently before
  constraints become strict?

Required reviewer evidence:
1. A GitHub review submitted as **Approve** or **Request changes**, with inline
   comments for findings.
2. Confirmation that migration SQL was reviewed against PostgreSQL 16.
3. Confirmation that the preflight and rollout sequence are acceptable.
4. No unresolved blocking comments before merge.

A green CI run is necessary but is not a substitute for this review. The author
must not approve their own pull request.


## Application write-path audit — 2026-12-22

The following application paths were inspected on this branch:

- `WorkoutService.create` resolves the student and instructor using the request
  tenant and passes both IDs to `WorkoutRepository.create`. The repository
  writes through `workout.create` inside a transaction, but does not itself
  carry a tenant column because the current Prisma `Workout` model has no
  `gymId`.
- `AssessmentService.create` resolves student and instructor in the actor's
  gym, then calls `AssessmentRepository.create`. The repository performs a
  direct `physicalAssessment.create`; the Prisma model likewise has no
  `gymId`.
- `AssessmentAppointmentService.create` resolves both parents in the passed
  gym and then inserts the appointment in a transaction. It acquires sorted
  transaction-scoped advisory locks for the student and instructor, which
  serialize competing appointment bookings that use this service. These
  locks are not shared with student/instructor gym reassignment, workout or
  assessment creation, nor arbitrary SQL writers.
- `WorkoutSessionService.schedule` asserts access to the workout, re-reads it
  with student and instructor constrained to the actor gym, then inserts a
  session with the workout and its student IDs. The session schema has no
  `gymId`; the trigger validates the workout/student pairing and that the
  student has a non-NULL gym.
- `ExercisePerformance` has exercise and student relations but no tenant key.
  Its trigger follows exercise → workout → student and checks that the
  performance student is the workout student and assigned to a gym. A
  complete inventory of every writer to this table is still required.

### Consequences and remaining blockers

1. The current triggers on workouts, assessments, appointments, workout
   sessions, and exercise performances are relationship checks, not
   declarative composite tenant foreign keys. Their ordinary SELECT/PERFORM
   reads do not lock the referenced parent rows. The separate reassignment
   triggers also use EXISTS checks without a shared lock protocol. The
   check-then-write race described above therefore remains possible for these
   relationships.
2. The appointment advisory lock protects only appointment overlap checks.
   It must not be interpreted as a tenant-integrity lock: parent reassignment
   and other child writers do not acquire the same keys.
3. The current Prisma models for Workout, PhysicalAssessment,
   AssessmentAppointment, WorkoutSession, and ExercisePerformance do not
   contain `gymId`. Therefore the composite-FK proposal for these records
   requires an explicit schema and write-path migration; it cannot be safely
   implemented by adding SQL constraints alone.
4. The student reassignment guard checks for workouts, assessments, and
   appointments; instructor reassignment checks those same three tables.
   Workout sessions and exercise performances are indirectly tied through
   workouts/exercises, but that dependency should be documented and covered
   by tests. Appointment creation's advisory locks do not synchronize with
   either reassignment guard.
5. `AssessmentAppointmentService.updateStatus` scopes the appointment update
   by both related gym relationships and uses a conditional status update,
   which is appropriate for state-transition concurrency. Its notification
   update is keyed by globally unique source keys; this is not a tenant
   ownership control.
6. The appointment list and create endpoints are mounted behind
   `authMiddleware` and ADMIN authorization. Workout and assessment routes
   are behind authentication and ADMIN/INSTRUCTOR authorization. This route
   check is necessary but does not replace the database relationship guard.

### Required next implementation slice

- Inventory all writers and update/delete paths for workouts, assessments,
  appointments, workout sessions, and exercise performances, including
  background jobs, seeders, and direct repository calls.
- Choose a consistent database-enforced tenant key strategy for these tables.
  If adding `gymId`, update Prisma models, all create/update services,
  repository input types, backfill/preflight, and indexes as one staged plan.
- Add composite unique parent keys and foreign keys only after the exact
  referenced key shapes are present in the schema and the write paths always
  populate the tenant key. For sessions and performances, propagate ownership
  through workout/exercise with keys that prevent a mismatched student from
  being paired to a different tenant's parent.
- Until declarative constraints are in place, use one proven serialization
  protocol shared by every child mutation and parent reassignment. Do not
  assume the existing appointment booking locks satisfy this requirement.
- Add PostgreSQL 16 integration tests with two independent Prisma clients,
  assert distinct `pg_backend_pid()` values, and use explicit test barriers
  to cover both orderings for appointment creation, workout/assessment
  creation, session scheduling, performance creation, and parent reassignment.
  Timed sleeps are not an acceptable synchronization primitive.
- Keep PR #62 blocked from merge/production rollout until these conditions,
  migration validation, preflight review, and independent review are complete.


## Second-pass application writer inventory — 2026-12-22

Reviewed the service, controller, and repository paths for workouts, assessments, appointments, sessions, exercises, and exercise performances on this branch.

### Direct writes and mutation paths observed

| Aggregate | Create/write path | Update/delete path | Tenant guard observed | Remaining concurrency concern |
|---|---|---|---|---|
| Workout | `WorkoutService.create` validates student and instructor by `gymId`, then `WorkoutRepository.create` inserts inside a Prisma transaction with audit log | `WorkoutService.delete` checks access and session count, then repository performs a scoped delete | Both related records are checked by tenant before create; delete scopes through both relations | Validation reads occur before the insert transaction. No database-level composite FK or shared lock ties both parent identities to the write. |
| Physical assessment | `AssessmentService.create` validates student and instructor by `gymId`, then `AssessmentRepository.create` inserts directly | `AssessmentService.delete` checks access, repository finds and deletes scoped record | Both parent records are checked before create; reads/deletes scope through student and instructor relations | Check-then-insert race remains; assessment create is not in a transaction shared with parent reassignment. |
| Assessment appointment | `AssessmentAppointmentService.create` validates both parents, then obtains sorted transaction-scoped advisory locks keyed by student and instructor, checks overlap, inserts appointment and notifications | `updateStatus` conditionally transitions SCHEDULED to COMPLETED/CANCELLED in a transaction | Tenant-scoped parent reads and relationship filters; overlap locks serialize bookings | The appointment locks are booking-specific and are not acquired by student/instructor reassignment or other child writers. They therefore do not establish a common parent-integrity protocol. |
| Workout session | `WorkoutSessionService.schedule` reads workout and related student/instructor under tenant scope, then inserts session with workoutId and studentId | `start` and `complete` use conditional updates with student/workout relationship filters | Rechecks session/student/workout relationship and tenant during state transitions | Schedule validation and insert are separate; session has no gymId and no composite FK enforcing workoutId/studentId equality or common tenant. |
| Exercise | `ExerciseService.create` verifies workout access then repository inserts; library item is independently checked | `update` and `delete` first read exercise through workout tenant scope, then repository mutates | Exercise access is derived through workout→student/instructor | The access read and later write are separate; a concurrent workout/parent mutation can invalidate the check. Exercise itself has no tenant key. |
| Exercise performance | `ExercisePerformanceService.record` resolves exercise through workout/student/instructor tenant scope, then inserts performance using workout.studentId | No update/delete route found in the reviewed service/controller path | Student ID is derived server-side from the workout, not accepted from request body | Parent relationship is checked before insert only; trigger SELECTs do not lock the parent rows against concurrent reassignment. |

### Additional findings

- The exercise-library item is global in the current schema (`ExerciseLibraryItem.name` is unique and it has no `gymId`). Its association with an exercise does not itself establish tenant ownership; confirm that global sharing is intentional and that no tenant-specific library data is expected.
- The current `WorkoutService.delete` performs a session-count check before the repository delete. This is a separate check-then-delete race for history preservation: a session can be scheduled after the count and before delete. The FK `workout_sessions.workoutId` with RESTRICT should prevent deletion once a session exists, but the service-level error may become a raw FK failure unless handled.
- Exercise and performance mutations are relationship-scoped at the application layer but do not carry tenant keys in their own rows. Any future direct SQL writer, maintenance script, or background job bypassing these services must be covered by database constraints/triggers.
- Appointment updateStatus is conditional on SCHEDULED and tenant relationships, but it does not share the create-side advisory locks. That is acceptable for status transition only if appointment parent reassignment is prohibited or coordinated by a shared integrity lock protocol.

### Required database strategy before merge

1. Inventory every direct Prisma and raw SQL writer (including test fixtures, scripts, jobs, and admin tools) for all six aggregates, and classify writes that can change studentId, instructorId, workoutId, or parent gymId.
2. Prefer composite foreign keys where the schema can represent the invariant without denormalizing tenant ownership. For workout/session/exercise/assessment graphs, consider adding explicit gymId to child rows and composite unique/FK constraints, or an equivalent normalized relation that PostgreSQL can enforce.
3. If a shared advisory-lock protocol is chosen, every child insert/update and every parent tenant reassignment must acquire the same stable lock keys in the same order within the same transaction. The current appointment-only keys do not satisfy this.
4. Do not rely on trigger SELECT checks alone for race safety. Prove lock compatibility and MVCC behavior for the exact PostgreSQL isolation level, then test both transaction orderings.
5. Replace sleep-based concurrency tests with two independent PrismaClient connections, verify distinct `pg_backend_pid()` values, and coordinate barriers so the interleaving is deterministic. Assert the final database state, not only HTTP responses.

### Current PR verification snapshot

The latest checked head was `394b383b998107725913ca340ca7e13a3eddd0e0`. GitHub Actions reported the EvoCore CI workflow completed successfully, and Vercel reported success. This verifies the checks reported for that commit only; it does not validate production preflight data, run a PostgreSQL 16 two-connection race proof unless explicitly included in the workflow, or replace independent review. No independent PR review was present at the time of the check.


## Latest verification recheck — 2026-12-23

Latest PR #62 head checked: `c4bbcbc7c7973a17c5c9e76a62225bb1ce1763fe`.
- GitHub Actions `EvoCore CI`: completed successfully (run 1014).
- Vercel: success.
- PR remains draft and has no independent review recorded.
- The current migration set still has only declarative composite tenant foreign keys for enrollments, payments, and attendance. The trigger-only relationships for workouts, assessments, appointments, sessions, and exercise performances remain exposed to the check-then-write race described above.
- The read-only tenant preflight has not been executed against a production or representative PostgreSQL snapshot in this workflow. Do not infer that legacy data is clean from CI.
- The attendance concurrency integration test still uses a timed sleep and the shared global Prisma client; it is not the required deterministic two-client/two-backend proof.
- The migrations have not been approved for production rollout. Keep the PR draft until the remaining relationship constraints/serialization strategy, deterministic PostgreSQL 16 race tests, preflight review, and independent migration review are complete.


## Schema-level feasibility review — 2026-12-23

A follow-up inspection of the current Prisma models and actual service write paths confirms that the remaining relationship graph cannot be closed by simply adding composite foreign keys to the existing schema:

- `Workout`, `PhysicalAssessment`, and `AssessmentAppointment` do not currently persist `gymId`. Their ownership is inferred from their Student and Instructor parents.
- `WorkoutSession` persists `workoutId` and `studentId`, but no tenant key. Its current trigger verifies the workout/student pair and that the student has a gym; it does not establish a declarative tenant FK.
- `Exercise` persists only `workoutId`; `ExercisePerformance` persists `exerciseId` and `studentId`, but neither stores `gymId`.
- `ExerciseLibraryItem` is intentionally modeled as a global catalog candidate (globally unique name, no `gymId`). It should not be given tenant constraints unless product requirements establish tenant-owned catalog entries.

The relevant write paths are not uniform: workout creation validates both parents before entering its transaction; assessment creation validates both parents and then writes through its repository; appointment creation uses sorted booking advisory locks that are not shared with parent reassignment; session scheduling validates and then inserts; exercise creation and performance recording derive ownership through the workout graph. Therefore, a safe composite-FK implementation requires a coordinated schema + migration + writer change, not a standalone SQL migration.

### Safe implementation decision

Do not add speculative `gymId` columns and constraints in isolation. The implementation must first define ownership propagation for the full graph, including whether `gymId` is denormalized onto Workout, PhysicalAssessment, AssessmentAppointment, WorkoutSession, Exercise, and ExercisePerformance; then update every writer and mutation path in the same staged change. The migration must provide a read-only preflight for each proposed backfill, preserve unresolved legacy rows for remediation, add matching unique parent keys, and add `NOT VALID` composite FKs only after every new write supplies the key. Parent reassignment must be constrained by those FKs or by a proven common lock protocol.

No schema or production migration was changed as part of this review: the repository does not yet provide enough evidence that all writers and legacy rows are covered. This is an intentional safety stop, not a completed tenant-integrity fix.

### Latest verification recheck — 2026-12-23 (current head)

Latest PR #62 head checked: `6b340b55237424edce6c7237af1156cb1c194e26`.
- GitHub Actions `EvoCore CI`: completed successfully (run 1022).
- Vercel: success.
- PR remains open and draft; no independent review or inline review threads are recorded.
- These checks verify this head's configured CI/deployment checks only. They do not establish production preflight cleanliness, validate the migration against a representative PostgreSQL 16 dataset, or prove the remaining cross-transaction races safe.
- Keep PR #62 draft and do not merge or deploy its tenant-integrity changes until the ownership-key design, complete writer migration, deterministic two-connection concurrency tests, production-like preflight/remediation, and independent review are complete.
