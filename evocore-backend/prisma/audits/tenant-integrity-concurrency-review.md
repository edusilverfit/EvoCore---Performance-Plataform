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
