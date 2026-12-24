# Tenant ownership key design for training and assessment aggregates

Status: design proposal; not applied to schema or production.
Branch: `fix/tenant-integrity-timezone-cancellation`.
Date: 2026-12-23.

## Objective

Make PostgreSQL, rather than application pre-checks alone, enforce that every training and assessment record belongs to exactly one gym and that its student, instructor, workout, and exercise parents belong to the same gym.

The current schema derives ownership through joins. This is insufficient to create declarative composite foreign keys for the entire graph and leaves check-then-insert windows in several services.

## Proposed ownership columns

Add a required `gymId` to these tenant-owned aggregates, after a read-only legacy preflight and a controlled backfill plan:

- `workouts`
- `physical_assessments`
- `assessment_appointments`
- `workout_sessions`
- `exercises`
- `exercise_performances`

Do not change `exercise_library`: it is currently a global catalog (globally unique name, no gym ownership). If product requirements later introduce gym-private catalog items, model that explicitly rather than silently changing its semantics.

## Proposed key graph

Parent candidate keys (unique indexes must exist before FKs are added):

- `students(id, gymId)`
- `instructors(id, gymId)`
- `workouts(id, studentId, gymId)`
- `workouts(id, instructorId, gymId)`
- `exercises(id, workoutId, gymId)`

Required child references:

| Child | Composite foreign keys / invariant |
|---|---|
| Workout | `(studentId, gymId) -> students(id, gymId)`; `(instructorId, gymId) -> instructors(id, gymId)` |
| PhysicalAssessment | Student and instructor composite references using `gymId` |
| AssessmentAppointment | Student and instructor composite references using `gymId` |
| WorkoutSession | `(workoutId, studentId, gymId) -> workouts(id, studentId, gymId)`; `(studentId, gymId) -> students(id, gymId)` |
| Exercise | `(workoutId, gymId) -> workouts(id, gymId)` (requires matching unique key on Workout) |
| ExercisePerformance | `(exerciseId, workoutId, gymId) -> exercises(id, workoutId, gymId)`; `(studentId, gymId) -> students(id, gymId)`; additionally enforce that its workout/student pair is the workout's student via a composite reference or a normalized ownership relation |

For clarity and to avoid an unprovable multi-hop join, the final implementation should add `(id, gymId)` unique keys to Workout and Exercise as well, and consider persisting `workoutId` on ExercisePerformance. This gives the performance row a direct composite FK to the workout and a direct composite FK to the exercise. A PostgreSQL constraint/trigger may still be required to guarantee that the referenced exercise belongs to that exact workout unless the composite key is modeled accordingly.

The schema author must verify every referenced column set has an exact UNIQUE/PRIMARY KEY target; PostgreSQL will not accept a composite FK merely because each component is individually unique.

## Writer changes required in the same rollout

1. WorkoutService.create: derive `gymId` from the authenticated actor, validate both parents in the transaction, and insert the same `gymId`. Do not accept tenant ownership from request JSON.
2. AssessmentService.create: same transaction-bound ownership propagation for student and instructor.
3. AssessmentAppointmentService.create: preserve booking overlap advisory locks, but include `gymId` in the inserted row and ensure the lock keys are not treated as the tenant integrity mechanism.
4. WorkoutSessionService.schedule: copy `gymId` from the workout selected under actor scope and insert it with `studentId`.
5. ExerciseService.create: derive `gymId` from the parent workout, never from client input. Updates must not change tenant ownership.
6. ExercisePerformanceService.record: derive `studentId`, `workoutId`, and `gymId` from the exercise/workout graph and persist all three.
7. Review every direct Prisma writer, repository, seed, test fixture, maintenance task, and background job. No route-only audit is sufficient.
8. Prevent parent tenant reassignment through declarative FKs; remove trigger-only guards only after equivalent constraints are validated and deployed.

## Staged migration plan

### Stage A — inventory and read-only preflight
- Add counts and row-level reports for NULL tenant keys, missing parents, student/instructor gym mismatches, exercise/workout mismatches, and session/performance student/workout mismatches.
- Run against a production-like PostgreSQL snapshot; record counts and remediation ownership.
- No automatic cross-gym reassignment or guessed backfill.

### Stage B — nullable columns and controlled backfill
- Add nullable `gymId` columns and supporting indexes concurrently where operationally appropriate.
- Backfill only where parent ownership is unambiguous and all parent gyms agree.
- Keep unresolved rows visible; do not force NOT NULL while unresolved legacy rows remain.
- Deploy writer code that always supplies `gymId`.

### Stage C — constraints
- Add parent composite unique indexes.
- Add composite FKs as `NOT VALID` to protect new writes while preserving unresolved legacy rows.
- Validate constraints only after preflight and remediation show zero violations.
- Set NOT NULL only after all rows are clean and writers have been verified.
- Review lock duration, table size, index build strategy, statement timeouts, and rollback plan before production execution.

### Stage D — concurrency proof
- PostgreSQL 16 integration tests must use two separately constructed Prisma clients and assert distinct `pg_backend_pid()` values.
- Use explicit barriers/advisory coordination, not `setTimeout`, to exercise both transaction orderings for child creation versus parent reassignment.
- Assert final persisted rows and SQLSTATE/constraint behavior, not merely HTTP status.
- Cover workout, assessment, appointment, session, exercise, and performance paths.

## Release gates

- No schema migration is production-ready until Stage A has been run on representative data.
- No FK is considered effective until its exact parent key exists and its constraint is validated.
- CI success alone does not prove the legacy dataset is clean.
- No PR merge/deployment until all write paths, two-client race tests, preflight remediation, migration review, and independent review are complete.

## Evidence reviewed

- `prisma/schema.prisma`: Workout, Exercise, WorkoutSession, ExercisePerformance, PhysicalAssessment, AssessmentAppointment currently do not store `gymId`.
- `src/services/WorkoutService.ts`: parent validation occurs before transaction insert.
- `src/services/AssessmentService.ts`: parent validation precedes repository create.
- `src/services/AssessmentAppointmentService.ts`: booking locks serialize overlap checks, not parent reassignment.
- `src/services/WorkoutSessionService.ts`: session ownership is derived from workout and student at schedule time.
- `src/services/ExerciseService.ts`: exercise ownership is derived through workout.
- `src/services/ExercisePerformanceService.ts`: student is derived through exercise -> workout.
- Existing migrations `20261222170000` and `20261222180000` use trigger-side existence checks and do not establish a common serialization protocol for all writers.
- Existing composite FK migration `20261222190000` covers enrollments, payments, and attendance only.

This document is a proposed design and audit artifact. It does not claim that schema changes, backfills, PostgreSQL 16 race tests, or production rollout have been performed.
