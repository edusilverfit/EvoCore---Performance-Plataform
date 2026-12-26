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
  let concurrentStudentUserId = "";
  let concurrentStudentId = "";

  beforeAll(async () => {
    const [gymA, gymB] = await Promise.all([
      prisma.gym.create({ data: { name: `Attendance Gym A ${suffix}` }, select: { id: true } }),
      prisma.gym.create({ data: { name: `Attendance Gym B ${suffix}` }, select: { id: true } }),
    ]);
    gymAId = gymA.id;
    gymBId = gymB.id;

    const [user, concurrentUser] = await Promise.all([
      prisma.user.create({
        data: {
          name: "Attendance Integration Student",
          email: `attendance-${suffix}@integration.evocore.test`,
          password: "not-a-real-password-hash",
          role: "STUDENT",
          active: true,
        },
        select: { id: true },
      }),
      prisma.user.create({
        data: {
          name: "Concurrent Attendance Integration Student",
          email: `attendance-concurrent-${suffix}@integration.evocore.test`,
          password: "not-a-real-password-hash",
          role: "STUDENT",
          active: true,
        },
        select: { id: true },
      }),
    ]);
    studentUserId = user.id;
    concurrentStudentUserId = concurrentUser.id;

    const [student, concurrentStudent] = await Promise.all([
      prisma.student.create({
        data: {
          userId: studentUserId,
          gymId: gymAId,
          active: true,
          qrCodeTokenHash: createHash("sha256").update(suffix).digest("hex"),
        },
        select: { id: true },
      }),
      prisma.student.create({
        data: { userId: concurrentStudentUserId, gymId: gymAId, active: true },
        select: { id: true },
      }),
    ]);
    studentId = student.id;
    concurrentStudentId = concurrentStudent.id;
  }, 30_000);

  afterAll(async () => {
    const studentIds = [studentId, concurrentStudentId].filter(Boolean);
    const userIds = [studentUserId, concurrentStudentUserId].filter(Boolean);
    const gymIds = [gymAId, gymBId].filter(Boolean);

    if (studentIds.length) {
      await prisma.attendance.deleteMany({
        where: { studentId: { in: studentIds } },
      });

      await prisma.student.deleteMany({
        where: { id: { in: studentIds } },
      });
    }

    if (userIds.length) {
      await prisma.user.deleteMany({
        where: { id: { in: userIds } },
      });
    }

    if (gymIds.length) {
      await prisma.gym.deleteMany({
        where: { id: { in: gymIds } },
      });
    }
  }, 30_000);


  it("scopes student ID and QR lookups to the requested gym", async () => {
    expect(await studentRepository.findById(studentId, gymAId)).toMatchObject({ id: studentId });
    await expect(studentRepository.findById(studentId, gymBId)).resolves.toBeNull();

    const qrHash = createHash("sha256").update(suffix).digest("hex");
    expect(await studentRepository.findByQrCodeTokenHash(qrHash, gymAId)).toMatchObject({ id: studentId });
    await expect(studentRepository.findByQrCodeTokenHash(qrHash, gymBId)).resolves.toBeNull();
  });

  it("prevents tenant reassignment after attendance history exists", async () => {
    const attendance = await attendanceRepository.create(studentId, gymAId);
    expect(attendance).toMatchObject({ studentId, gymId: gymAId });

    await expect(attendanceRepository.create(studentId, gymAId)).rejects.toMatchObject({
      statusCode: 409,
    });

    await expect(
      prisma.student.update({ where: { id: studentId }, data: { gymId: gymBId } })
    ).rejects.toThrow(/Cannot reassign a student to another gym/);

    await expect(attendanceRepository.findByStudent(studentId, gymAId)).resolves.toHaveLength(1);
    await expect(attendanceRepository.findByStudent(studentId, gymBId)).resolves.toHaveLength(0);
    await expect(attendanceRepository.countByStudent(studentId, gymAId)).resolves.toBe(1);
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
      await tx.student.update({ where: { id: concurrentStudentId }, data: { gymId: gymAId } });
      signalUpdate();
      await holdUpdate;
      await tx.student.update({ where: { id: concurrentStudentId }, data: { gymId: gymBId } });
    });

    await updateLocked;
    const pendingCheckIn = attendanceRepository.create(concurrentStudentId, gymAId);
    const pendingCheckInAssertion = expect(pendingCheckIn).rejects.toMatchObject({
      statusCode: 404,
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    releaseUpdate();
    await reassignment;

    await pendingCheckInAssertion;
    expect(
      await prisma.attendance.count({ where: { studentId: concurrentStudentId, gymId: gymAId } })
    ).toBe(0);
  });
});
