import { randomUUID, createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "../lib/prisma";
import { AttendanceRepository } from "./AttendanceRepository";
import { StudentRepository } from "./StudentRepository";

describe("PostgreSQL integration: attendance tenant isolation", () => {
  const attendanceRepository = new AttendanceRepository();
  const studentRepository = new StudentRepository();
  const suffix = randomUUID();
  let gymAId = "";
  let gymBId = "";
  let studentUserId = "";
  let studentId = "";
  const createdAttendanceIds: string[] = [];

  beforeAll(async () => {
    const [gymA, gymB] = await Promise.all([
      prisma.gym.create({ data: { name: `Attendance Gym A ${suffix}` }, select: { id: true } }),
      prisma.gym.create({ data: { name: `Attendance Gym B ${suffix}` }, select: { id: true } }),
    ]);
    gymAId = gymA.id;
    gymBId = gymB.id;

    const user = await prisma.user.create({
      data: {
        name: "Attendance Integration Student",
        email: `attendance-${suffix}@integration.evocore.test`,
        password: "not-a-real-password-hash",
        role: "STUDENT",
        active: true,
      },
      select: { id: true },
    });
    studentUserId = user.id;

    const student = await prisma.student.create({
      data: {
        userId: studentUserId,
        gymId: gymAId,
        active: true,
        qrCodeTokenHash: createHash("sha256").update(suffix).digest("hex"),
      },
      select: { id: true },
    });
    studentId = student.id;
  }, 30_000);

  afterAll(async () => {
    if (studentId) {
      await prisma.attendance.deleteMany({ where: { studentId } });
      await prisma.student.deleteMany({ where: { id: studentId } });
    }
    if (studentUserId) {
      await prisma.user.deleteMany({ where: { id: studentUserId } });
    }
    if (gymAId) await prisma.gym.deleteMany({ where: { id: gymAId } });
    if (gymBId) await prisma.gym.deleteMany({ where: { id: gymBId } });
  }, 30_000);

  it("scopes student ID and QR lookups to the requested gym", async () => {
    expect(await studentRepository.findById(studentId, gymAId)).toMatchObject({ id: studentId });
    await expect(studentRepository.findById(studentId, gymBId)).resolves.toBeNull();

    const qrHash = createHash("sha256").update(suffix).digest("hex");
    expect(await studentRepository.findByQrCodeTokenHash(qrHash, gymAId)).toMatchObject({ id: studentId });
    await expect(studentRepository.findByQrCodeTokenHash(qrHash, gymBId)).resolves.toBeNull();
  });

  it("persists attendance ownership and keeps history isolated after a student changes gyms", async () => {
    const attendance = await attendanceRepository.create(studentId, gymAId);
    createdAttendanceIds.push(attendance.id);

    expect(attendance).toMatchObject({ studentId, gymId: gymAId });
    await expect(attendanceRepository.create(studentId, gymAId)).rejects.toMatchObject({
      statusCode: 409,
    });

    await prisma.student.update({ where: { id: studentId }, data: { gymId: gymBId } });

    await expect(attendanceRepository.create(studentId, gymAId)).rejects.toMatchObject({
      statusCode: 404,
    });
    // The current student association is no longer in Gym A, and the record
    // must never be reclassified as Gym B attendance.
    await expect(attendanceRepository.findByStudent(studentId, gymAId)).resolves.toHaveLength(0);
    await expect(attendanceRepository.findByStudent(studentId, gymBId)).resolves.toHaveLength(0);
    await expect(attendanceRepository.countByStudent(studentId, gymAId)).resolves.toBe(0);
    await expect(attendanceRepository.countByStudent(studentId, gymBId)).resolves.toBe(0);
    await expect(prisma.attendance.count({ where: { studentId, gymId: gymAId } })).resolves.toBe(1);
  });

  it("revalidates the tenant after a concurrent gym reassignment commits", async () => {
    let releaseUpdate!: () => void;
    let signalUpdate!: () => void;
    const updateLocked = new Promise<void>((resolve) => {
      signalUpdate = resolve;
    });
    const holdUpdate = new Promise<void>((resolve) => {
      releaseUpdate = resolve;
    });

    const reassignment = prisma.$transaction(async (tx) => {
      await tx.student.update({ where: { id: studentId }, data: { gymId: gymAId } });
      signalUpdate();
      await holdUpdate;
      await tx.student.update({ where: { id: studentId }, data: { gymId: gymBId } });
    });

    await updateLocked;
    const pendingCheckIn = attendanceRepository.create(studentId, gymAId);
    // Attach the rejection assertion immediately so Vitest does not report
    // the expected 404 as an unhandled rejection while the row lock is held.
    const pendingCheckInAssertion = expect(pendingCheckIn).rejects.toMatchObject({
      statusCode: 404,
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    releaseUpdate();
    await reassignment;

    await pendingCheckInAssertion;
    expect(await prisma.attendance.count({ where: { studentId, gymId: gymAId } })).toBe(1);
  });
});
