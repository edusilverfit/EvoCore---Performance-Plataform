import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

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

vi.mock("../lib/prisma", () => ({
  prisma: {},
}));

vi.mock("./tools/financial.tool", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("./tools/financial.tool")>();

  return {
    ...actual,
    getMonthlyRevenue: mocks.getMonthlyRevenue,
  };
});

vi.mock("./tools/evolution.tool", () => ({
  getStudentEvolution: mocks.getStudentEvolution,
}));

import { AiService } from "./ai.service";

describe("AiService", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.searchStudent.mockResolvedValue([]);
    mocks.listDelinquentStudents.mockResolvedValue([]);
    mocks.listInactiveStudents.mockResolvedValue([]);
    mocks.getMonthlyRevenue.mockResolvedValue({});
    mocks.getStudentEvolution.mockResolvedValue({});
  });

  describe("getAvailableTools", () => {
    it("offers all tools to ADMIN", () => {
      const tools = new AiService().getAvailableTools("ADMIN");

      expect(tools).toHaveLength(5);
      expect(tools.map((tool) => tool.name)).toEqual([
        "searchStudent",
        "listDelinquentStudents",
        "listInactiveStudents",
        "getMonthlyRevenue",
        "getStudentEvolution",
      ]);
    });

    it("offers only authorized tools to INSTRUCTOR", () => {
      const tools = new AiService().getAvailableTools("INSTRUCTOR");

      expect(tools.map((tool) => tool.name)).toEqual([
        "searchStudent",
        "getStudentEvolution",
      ]);
    });

    it("returns no tools for unauthorized roles", () => {
      expect(new AiService().getAvailableTools("STUDENT")).toEqual([]);
      expect(new AiService().getAvailableTools("")).toEqual([]);
    });

    it("includes descriptions and input schemas in available tools", () => {
      const tools = new AiService().getAvailableTools("ADMIN");

      for (const tool of tools) {
        expect(tool.description).toBeTruthy();
        expect(tool.inputSchema).toBeDefined();
      }
    });
  });

  describe("executeTool permissions", () => {
    it("rejects unknown tools", async () => {
      await expect(
        new AiService().executeTool("unknownTool", {}, "ADMIN")
      ).rejects.toMatchObject({
        statusCode: 404,
        code: "AI_TOOL_NOT_FOUND",
      });
    });

    it("rejects tools when the role is unauthorized", async () => {
      await expect(
        new AiService().executeTool(
          "getMonthlyRevenue",
          {},
          "INSTRUCTOR"
        )
      ).rejects.toMatchObject({
        statusCode: 403,
        code: "ACCESS_DENIED",
      });
    });

    it("rejects all tools for unknown roles", async () => {
      await expect(
        new AiService().executeTool("searchStudent", {}, "STUDENT")
      ).rejects.toMatchObject({
        statusCode: 403,
        code: "ACCESS_DENIED",
      });
    });
  });

  describe("searchStudent", () => {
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

    it("accepts a search without an optional limit", async () => {
      await new AiService().executeTool(
        "searchStudent",
        { query: "Maria" },
        "ADMIN"
      );

      expect(mocks.searchStudent).toHaveBeenCalledWith(
        "Maria",
        "ADMIN",
        undefined
      );
    });

    it("rejects malformed search arguments", async () => {
      await expect(
        new AiService().executeTool(
          "searchStudent",
          { query: "a" },
          "ADMIN"
        )
      ).rejects.toThrow();

      expect(mocks.searchStudent).not.toHaveBeenCalled();
    });

    it("rejects extra search properties", async () => {
      await expect(
        new AiService().executeTool(
          "searchStudent",
          { query: "Ana", extra: true },
          "ADMIN"
        )
      ).rejects.toThrow();

      expect(mocks.searchStudent).not.toHaveBeenCalled();
    });

    it("rejects null or missing search input", async () => {
      await expect(
        new AiService().executeTool("searchStudent", null, "ADMIN")
      ).rejects.toThrow();

      await expect(
        new AiService().executeTool("searchStudent", {}, "ADMIN")
      ).rejects.toThrow();
    });
  });

  describe("listDelinquentStudents", () => {
    it("executes the tool successfully", async () => {
      mocks.listDelinquentStudents.mockResolvedValue([
        { id: "student-1" },
      ]);

      const result = await new AiService().executeTool(
        "listDelinquentStudents",
        {},
        "ADMIN"
      );

      expect(mocks.listDelinquentStudents).toHaveBeenCalledOnce();
      expect(result).toEqual([{ id: "student-1" }]);
    });

    it("accepts null input", async () => {
      await new AiService().executeTool(
        "listDelinquentStudents",
        null,
        "ADMIN"
      );

      expect(mocks.listDelinquentStudents).toHaveBeenCalledOnce();
    });

    it("rejects unexpected arguments", async () => {
      await expect(
        new AiService().executeTool(
          "listDelinquentStudents",
          { studentId: "123" },
          "ADMIN"
        )
      ).rejects.toThrow();

      expect(mocks.listDelinquentStudents).not.toHaveBeenCalled();
    });
  });

  describe("listInactiveStudents", () => {
    it("executes the tool successfully", async () => {
      mocks.listInactiveStudents.mockResolvedValue([
        { id: "student-2" },
      ]);

      const result = await new AiService().executeTool(
        "listInactiveStudents",
        {},
        "ADMIN"
      );

      expect(mocks.listInactiveStudents).toHaveBeenCalledOnce();
      expect(result).toEqual([{ id: "student-2" }]);
    });

    it("accepts null input", async () => {
      await new AiService().executeTool(
        "listInactiveStudents",
        null,
        "ADMIN"
      );

      expect(mocks.listInactiveStudents).toHaveBeenCalledOnce();
    });

    it("rejects unexpected arguments", async () => {
      await expect(
        new AiService().executeTool(
          "listInactiveStudents",
          { limit: 10 },
          "ADMIN"
        )
      ).rejects.toThrow();

      expect(mocks.listInactiveStudents).not.toHaveBeenCalled();
    });
  });

  describe("getMonthlyRevenue", () => {
    it("executes the tool with valid arguments", async () => {
      mocks.getMonthlyRevenue.mockResolvedValue({
        total: 15000,
      });

      const result = await new AiService().executeTool(
        "getMonthlyRevenue",
        { month: 12, year: 2026 },
        "ADMIN"
      );

      expect(mocks.getMonthlyRevenue).toHaveBeenCalledWith({
        month: 12,
        year: 2026,
      });

      expect(result).toEqual({ total: 15000 });
    });

    it("accepts null input when allowed by the schema", async () => {
      const service = new AiService();

      await expect(
        service.executeTool("getMonthlyRevenue", null, "ADMIN")
      ).resolves.toBeDefined();
    });

    it("rejects invalid financial arguments", async () => {
      await expect(
        new AiService().executeTool(
          "getMonthlyRevenue",
          { month: 13, year: 2026 },
          "ADMIN"
        )
      ).rejects.toThrow();

      expect(mocks.getMonthlyRevenue).not.toHaveBeenCalled();
    });
  });

  describe("getStudentEvolution", () => {
    it("executes the tool with a valid student ID", async () => {
      const studentId = "550e8400-e29b-41d4-a716-446655440000";

      mocks.getStudentEvolution.mockResolvedValue({
        studentId,
        evolution: [],
      });

      const result = await new AiService().executeTool(
        "getStudentEvolution",
        { studentId },
        "INSTRUCTOR"
      );

      expect(mocks.getStudentEvolution).toHaveBeenCalledWith(studentId);

      expect(result).toEqual({
        studentId,
        evolution: [],
      });
    });

    it("rejects an invalid UUID", async () => {
      await expect(
        new AiService().executeTool(
          "getStudentEvolution",
          { studentId: "invalid-id" },
          "ADMIN"
        )
      ).rejects.toThrow();

      expect(mocks.getStudentEvolution).not.toHaveBeenCalled();
    });

    it("rejects missing student ID", async () => {
      await expect(
        new AiService().executeTool(
          "getStudentEvolution",
          {},
          "ADMIN"
        )
      ).rejects.toThrow();

      expect(mocks.getStudentEvolution).not.toHaveBeenCalled();
    });

    it("rejects unexpected arguments", async () => {
      await expect(
        new AiService().executeTool(
          "getStudentEvolution",
          {
            studentId: "550e8400-e29b-41d4-a716-446655440000",
            extra: true,
          },
          "ADMIN"
        )
      ).rejects.toThrow();

      expect(mocks.getStudentEvolution).not.toHaveBeenCalled();
    });
  });

  it("rejects null input", async () => {
  await expect(
    new AiService().executeTool(
      "getStudentEvolution",
      null,
      "ADMIN"
    )
  ).rejects.toThrow();

  expect(mocks.getStudentEvolution).not.toHaveBeenCalled();
});
});