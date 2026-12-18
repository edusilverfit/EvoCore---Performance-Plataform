import { spawnSync } from "node:child_process";
import pg from "pg";

const { Client } = pg;

const baselineMigrations = [
  "20261121205258_init",
  "20261122232821_add_user_active",
  "20261125023517_add_plan_active",
  "20261126232940_add_payments_module",
  "20261127001300_add_cancelled_payment_status",
  "20261203232500_add_assessment_agenda_and_notifications",
  "20261204030616_audit_log",
  "20261204110000_add_workout_category",
  "20261210140000_reconcile_existing_schema",
];

const requiredTables = [
  "Gym", "_GymToUser", "users", "students", "instructors",
  "membership_plans", "enrollments", "payments", "attendance",
  "workouts", "exercises", "physical_assessments", "body_measurements",
  "progress_photos", "assessment_appointments", "notifications", "audit_logs",
];

const requiredColumns = [
  "users.active",
  "students.userId",
  "instructors.userId",
  "membership_plans.active",
  "payments.enrollmentId",
  "workouts.category",
  "exercises.weight",
  "exercises.executionNotes",
  "exercises.exerciseOrder",
  "assessment_appointments.status",
  "notifications.sourceKey",
  "audit_logs.action",
];

const requiredIndexes = [
  "users_email_key", "students_userId_key", "instructors_userId_key",
  "body_measurements_assessmentId_key", "progress_photos_assessmentId_key",
  "_GymToUser_B_index", "attendance_checkInAt_idx", "attendance_studentId_idx",
  "enrollments_planId_idx", "enrollments_studentId_idx",
  "payments_status_idx", "payments_studentId_idx", "workouts_studentId_idx",
  "audit_logs_actorId_createdAt_idx",
  "audit_logs_entityType_entityId_createdAt_idx",
  "audit_logs_action_createdAt_idx",
  "assessment_appointments_scheduledAt_status_idx",
  "assessment_appointments_studentId_idx",
  "assessment_appointments_instructorId_idx",
  "notifications_userId_sourceKey_key",
  "notifications_userId_readAt_createdAt_idx",
];

const requiredForeignKeys = [
  "_GymToUser_A_fkey", "_GymToUser_B_fkey", "students_userId_fkey",
  "instructors_userId_fkey", "enrollments_studentId_fkey",
  "enrollments_planId_fkey", "payments_studentId_fkey",
  "payments_enrollmentId_fkey", "attendance_studentId_fkey",
  "workouts_studentId_fkey", "workouts_instructorId_fkey",
  "exercises_workoutId_fkey", "physical_assessments_studentId_fkey",
  "physical_assessments_instructorId_fkey",
  "body_measurements_assessmentId_fkey",
  "assessment_appointments_studentId_fkey",
  "assessment_appointments_instructorId_fkey",
  "notifications_userId_fkey", "audit_logs_actorId_fkey",
];

const requiredEnumValues = {
  Role: ["ADMIN", "INSTRUCTOR", "STUDENT"],
  PaymentStatus: ["PENDING", "PAID", "OVERDUE", "CANCELLED"],
  EnrollmentStatus: ["ACTIVE", "EXPIRED", "CANCELLED"],
  AssessmentAppointmentStatus: ["SCHEDULED", "COMPLETED", "CANCELLED"],
  NotificationType: [
    "ASSESSMENT_APPOINTMENT", "PAYMENT_DUE", "NEW_STUDENT",
    "ASSESSMENT_COMPLETED",
  ],
  AuditAction: [
    "STUDENT_CREATED", "STUDENT_UPDATED", "WORKOUT_CREATED",
    "PAYMENT_MARKED_PAID",
  ],
  AuditEntityType: ["STUDENT", "WORKOUT", "PAYMENT"],
  WorkoutCategory: ["STRENGTH", "RUNNING", "CROSSFIT", "HYROX"],
};

function assertAll(label, required, actual) {
  const missing = required.filter((item) => !actual.has(item));
  if (missing.length) {
    throw new Error(
      `Baseline interrompido: objetos ausentes/incompatíveis em ${label}: ${missing.join(", ")}`,
    );
  }
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL não definida; baseline cancelado.");
  }

  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL.includes("sslmode=require")
      ? { rejectUnauthorized: false }
      : undefined,
  });

  await client.connect();

  try {
    const tablesResult = await client.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'",
    );
    assertAll(
      "tabelas",
      requiredTables,
      new Set(tablesResult.rows.map((row) => row.table_name)),
    );

    const columnsResult = await client.query(
      "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'",
    );
    assertAll(
      "colunas",
      requiredColumns,
      new Set(columnsResult.rows.map((row) => `${row.table_name}.${row.column_name}`)),
    );

    const indexesResult = await client.query(
      "SELECT indexname FROM pg_indexes WHERE schemaname = 'public'",
    );
    assertAll(
      "índices",
      requiredIndexes,
      new Set(indexesResult.rows.map((row) => row.indexname)),
    );

    const foreignKeysResult = await client.query(
      "SELECT conname FROM pg_constraint WHERE connamespace = 'public'::regnamespace AND contype = 'f'",
    );
    assertAll(
      "chaves estrangeiras",
      requiredForeignKeys,
      new Set(foreignKeysResult.rows.map((row) => row.conname)),
    );

    const enumResult = await client.query(
      `SELECT t.typname AS enum_name, e.enumlabel
       FROM pg_type t
       JOIN pg_enum e ON e.enumtypid = t.oid
       JOIN pg_namespace n ON n.oid = t.typnamespace
       WHERE n.nspname = 'public'`,
    );
    const enumValues = new Map();
    for (const row of enumResult.rows) {
      if (!enumValues.has(row.enum_name)) enumValues.set(row.enum_name, new Set());
      enumValues.get(row.enum_name).add(row.enumlabel);
    }
    for (const [enumName, values] of Object.entries(requiredEnumValues)) {
      const actual = enumValues.get(enumName) ?? new Set();
      assertAll(`enum ${enumName}`, values, actual);
    }

    const migrationTable = await client.query(
      "SELECT to_regclass('public.\"_prisma_migrations\"') IS NOT NULL AS exists",
    );

    let applied = new Set();
    if (migrationTable.rows[0].exists) {
      const existing = await client.query(
        'SELECT migration_name, finished_at, rolled_back_at FROM public."_prisma_migrations"',
      );
      for (const row of existing.rows) {
        if (row.rolled_back_at || !row.finished_at) {
          throw new Error(
            `Baseline interrompido: migração ${row.migration_name} tem estado incompleto no histórico Prisma.`,
          );
        }
        applied.add(row.migration_name);
      }
    }

    for (const migration of baselineMigrations) {
      if (applied.has(migration)) continue;

      console.log(`Reconhecendo estrutura preexistente: ${migration}`);
      const result = spawnSync(
        "npx",
        ["prisma", "migrate", "resolve", "--applied", migration],
        { cwd: process.cwd(), stdio: "inherit", shell: false },
      );

      if (result.error) throw result.error;
      if (result.status !== 0) {
        throw new Error(`Falha ao registrar baseline da migração ${migration}.`);
      }
    }

    console.log(
      "Baseline concluído: as 9 migrações históricas foram reconhecidas após validação estrutural.",
    );
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
