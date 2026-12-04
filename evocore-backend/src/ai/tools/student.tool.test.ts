import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  listDelinquentStudents,
  listInactiveStudents,
  searchStudent,
} from "./student.tool";

const mocks = vi.hoisted(() => ({
  findStudents: vi.fn(),
  findPayments: vi.fn(),
}));

vi.mock("../../lib/prisma", () => ({
  prisma: {
    student: { findMany: mocks.findStudents },
    payment: { findMany: mocks.findPayments },
  },
}));

describe("student AI tools", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("searches students by name and email for administrators", async () => {
    mocks.findStudents.mockResolvedValue([
      {
        id: "student-1",
        active: true,
        user: { name: "Ana Silva", email: "ana@example.test", active: true },
      },
    ]);

    const result = await searchStudent("ana", "ADMIN");

    expect(mocks.findStudents).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { user: { is: { name: { contains: "ana", mode: "insensitive" } } } },
            {
              user: {
                is: {
                  email: { contains: "ana", mode: "insensitive" },
                },
              },
            },
          ],
        },
        take: 10,
      })
    );
    expect(result).toEqual([
      {
        id: "student-1",
        name: "Ana Silva",
        email: "ana@example.test",
        active: true,
      },
    ]);
  });

  it("limits instructor searches to active students and omits email", async () => {
    mocks.findStudents.mockResolvedValue([
      { id: "student-1", user: { name: "Ana Silva" } },
    ]);

    const result = await searchStudent("ana", "INSTRUCTOR");

    expect(mocks.findStudents).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          active: true,
          user: {
            is: {
              active: true,
              name: { contains: "ana", mode: "insensitive" },
            },
          },
        },
      })
    );
    expect(result).toEqual([{ id: "student-1", name: "Ana Silva" }]);
  });

  it("groups overdue pending payments by student and sums amounts", async () => {
    const now = new Date("2026-12-04T12:00:00.000Z");
    const student = {
      user: { name: "Ana Silva", email: "ana@example.test" },
    };
    mocks.findPayments.mockResolvedValue([
      {
        studentId: "student-1",
        amount: "12.50",
        dueDate: new Date("2026-11-01T00:00:00.000Z"),
        student,
      },
      {
        studentId: "student-1",
        amount: "7.25",
        dueDate: new Date("2026-11-15T00:00:00.000Z"),
        student,
      },
    ]);

    const result = await listDelinquentStudents(now);

    expect(mocks.findPayments).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: { in: ["PENDING", "OVERDUE"] },
          dueDate: { lt: now },
        },
      })
    );
    expect(result).toEqual([
      {
        studentId: "student-1",
        name: "Ana Silva",
        email: "ana@example.test",
        overduePayments: 2,
        amountDue: 19.75,
        oldestDueDate: new Date("2026-11-01T00:00:00.000Z"),
      },
    ]);
  });

  it("lists inactive students with the reason they are inactive", async () => {
    mocks.findStudents.mockResolvedValue([
      {
        id: "student-2",
        active: true,
        updatedAt: new Date("2026-12-01T00:00:00.000Z"),
        user: {
          name: "Bruno Costa",
          email: "bruno@example.test",
          active: false,
        },
      },
    ]);

    const result = await listInactiveStudents();

    expect(mocks.findStudents).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { active: false },
            { user: { is: { active: false } } },
          ],
        },
        take: 100,
      })
    );
    expect(result[0]).toMatchObject({
      id: "student-2",
      active: false,
      inactiveReasons: ["USER_DISABLED"],
    });
  });
});
