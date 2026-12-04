import { beforeEach, describe, expect, it, vi } from "vitest";
import { AiService } from "./ai.service";

const mocks = vi.hoisted(() => ({
  searchStudent: vi.fn(),
  listDelinquentStudents: vi.fn(),
  listInactiveStudents: vi.fn(),
  getMonthlyRevenue: vi.fn(),
  getStudentEvolution: vi.fn(),
}));

vi.mock("./tools/student.tool", () => ({
  searchStudent: mocks.searchStudent,
  listDelinquentStudents: mocks.listDelinquentStudents,
  listInactiveStudents: mocks.listInactiveStudents,
}));

vi.mock("./tools/financial.tool", () => ({
  getMonthlyRevenue: mocks.getMonthlyRevenue,
  monthlyRevenueInputSchema: {
    parse: (value: unknown) => value,
  },
}));

vi.mock("./tools/evolution.tool", () => ({
  getStudentEvolution: mocks.getStudentEvolution,
}));

describe("AiService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("offers only role-appropriate tools", () => {
    const service = new AiService();

    expect(service.getAvailableTools("ADMIN")).toHaveLength(5);
    expect(service.getAvailableTools("INSTRUCTOR").map((tool) => tool.name)).toEqual([
      "searchStudent",
      "getStudentEvolution",
    ]);
    expect(service.getAvailableTools("STUDENT")).toEqual([]);
  });

  it("validates and dispatches a student search", async () => {
    mocks.searchStudent.mockResolvedValue([{ id: "student-1" }]);

    const result = await new AiService().executeTool(
      "searchStudent",
      { query: "  Ana  ", limit: 5 },
      "INSTRUCTOR"
    );

    expect(mocks.searchStudent).toHaveBeenCalledWith(
      "Ana",
      "INSTRUCTOR",
      5
    );
    expect(result).toEqual([{ id: "student-1" }]);
  });

  it("blocks financial tools for instructors and rejects unknown tools", async () => {
    const service = new AiService();

    await expect(
      service.executeTool("getMonthlyRevenue", {}, "INSTRUCTOR")
    ).rejects.toMatchObject({ statusCode: 403, code: "ACCESS_DENIED" });

    await expect(
      service.executeTool("unknownTool", {}, "ADMIN")
    ).rejects.toMatchObject({ statusCode: 404, code: "AI_TOOL_NOT_FOUND" });
  });

  it("rejects malformed tool arguments", async () => {
    await expect(
      new AiService().executeTool("searchStudent", { query: "a" }, "ADMIN")
    ).rejects.toThrow();
    expect(mocks.searchStudent).not.toHaveBeenCalled();
  });
});
