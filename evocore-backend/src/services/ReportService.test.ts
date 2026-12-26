import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  studentFindFirst: vi.fn(),
  assessmentFindMany: vi.fn(),
  attendanceCount: vi.fn(),
  generateChart: vi.fn(),
  imageFromUrl: vi.fn(),
  createDocument: vi.fn(),
  doc: null as any,
  text: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    student: { findFirst: mocks.studentFindFirst },
    physicalAssessment: { findMany: mocks.assessmentFindMany },
    attendance: { count: mocks.attendanceCount },
  },
}));

vi.mock("./ChartService", () => ({
  ChartService: class {
    generateChart = mocks.generateChart;
  },
}));

vi.mock("./ReportPdfService", () => ({
  ReportPdfService: class {
    createDocument = mocks.createDocument;
    imageFromUrl = mocks.imageFromUrl;
  },
}));

import { ReportService } from "./ReportService";

function createFakeDocument() {
  const listeners = new Map<string, Array<(...args: any[]) => void>>();
  const doc: any = {
    page: { width: 595, height: 842 },
    on: vi.fn((event: string, callback: (...args: any[]) => void) => {
      listeners.set(event, [...(listeners.get(event) ?? []), callback]);
      return doc;
    }),
    once: vi.fn((event: string, callback: (...args: any[]) => void) => {
      listeners.set(event, [...(listeners.get(event) ?? []), callback]);
      return doc;
    }),
    rect: vi.fn(() => doc),
    fill: vi.fn(() => doc),
    fillColor: vi.fn(() => doc),
    fontSize: vi.fn(() => doc),
    text: mocks.text.mockImplementation(() => doc),
    moveDown: vi.fn(() => doc),
    addPage: vi.fn(() => doc),
    image: vi.fn(() => doc),
    end: vi.fn(() => {
      for (const callback of listeners.get("end") ?? []) callback();
    }),
  };
  return doc;
}

describe("ReportService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.doc = createFakeDocument();
    mocks.createDocument.mockReturnValue(mocks.doc);
    mocks.studentFindFirst.mockResolvedValue({
      id: "student-1",
      user: { name: "Aluno Teste" },
    });
    mocks.assessmentFindMany.mockResolvedValue([]);
    mocks.attendanceCount.mockResolvedValue(12);
    mocks.generateChart.mockResolvedValue(Buffer.from("chart"));
  });

  it("registers PDF stream completion before ending the document", async () => {
    const result = await new ReportService().generateStudentReport("student-1", "gym-1");

    expect(result).toEqual(Buffer.alloc(0));
    expect(mocks.doc.once).toHaveBeenCalledWith("end", expect.any(Function));
    expect(mocks.doc.once).toHaveBeenCalledWith("error", expect.any(Function));
    expect(mocks.doc.end).toHaveBeenCalledOnce();
  });

  it("loads only the student's report identity and scopes report queries to the gym", async () => {
    await new ReportService().generateStudentReport("student-1", "gym-1");

    expect(mocks.studentFindFirst).toHaveBeenCalledWith({
      where: { id: "student-1", gymId: "gym-1" },
      select: {
        id: true,
        user: { select: { name: true } },
      },
    });
    expect(mocks.assessmentFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        studentId: "student-1",
        student: { is: { gymId: "gym-1" } },
        instructor: { is: { gymId: "gym-1" } },
      },
    }));
    expect(mocks.attendanceCount).toHaveBeenCalledWith({
      where: { studentId: "student-1", student: { is: { gymId: "gym-1" } } },
    });
  });

  it("does not report zero change when the first or last weight measurement is missing", async () => {
    mocks.assessmentFindMany.mockResolvedValue([
      {
        createdAt: new Date("2026-01-01T12:00:00.000Z"),
        weight: null,
        bodyFatPercentage: null,
        bmi: null,
        muscleMass: null,
        measurements: null,
        photos: null,
      },
      {
        createdAt: new Date("2026-02-01T12:00:00.000Z"),
        weight: 80,
        bodyFatPercentage: 20,
        bmi: 25,
        muscleMass: 60,
        measurements: null,
        photos: null,
      },
    ]);

    await new ReportService().generateStudentReport("student-1", "gym-1");

    expect(mocks.text).toHaveBeenCalledWith(expect.stringContaining("Peso: Não disponível"), expect.anything());
    expect(mocks.generateChart).toHaveBeenCalledWith(
      "Peso",
      ["01/01/2026", "01/02/2026"],
      [null, 80],
    );
  });

  it("returns a not-found error instead of generating another tenant's report", async () => {
    mocks.studentFindFirst.mockResolvedValue(null);

    await expect(new ReportService().generateStudentReport("foreign-student", "gym-1"))
      .rejects.toMatchObject({ statusCode: 404, code: "STUDENT_NOT_FOUND" });

    expect(mocks.assessmentFindMany).not.toHaveBeenCalled();
    expect(mocks.attendanceCount).not.toHaveBeenCalled();
  });
});
