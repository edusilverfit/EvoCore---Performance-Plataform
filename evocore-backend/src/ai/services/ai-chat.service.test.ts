import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiChatService } from "./ai-chat.service";

const mocks = vi.hoisted(() => {
  class MockAPIError extends Error {
    status: number;

    constructor(status: number) {
      super("provider request failed");
      this.status = status;
    }
  }

  return {
    create: vi.fn(),
    getAvailableTools: vi.fn(),
    executeTool: vi.fn(),
    APIError: MockAPIError,
  };
});

vi.mock("openai", () => ({
  default: class {
    static APIError = mocks.APIError;
    chat = { completions: { create: mocks.create } };
  },
}));

vi.mock("../ai.service", () => ({
  AiService: class {
    getAvailableTools = mocks.getAvailableTools;
    executeTool = mocks.executeTool;
  },
}));

const searchStudentTool = {
  name: "searchStudent",
  description: "Busca alunos por nome.",
  inputSchema: {
    type: "object" as const,
    properties: { query: { type: "string" } },
    required: ["query"],
    additionalProperties: false,
  },
};

beforeEach(() => {
  vi.stubEnv("OPENAI_API_KEY", "test-api-key");
  vi.stubEnv("OPENAI_MODEL", "");
  mocks.getAvailableTools.mockReturnValue([searchStudentTool]);
  mocks.executeTool.mockResolvedValue([
    { id: "student-1", name: "Ana", email: "ana@example.test" },
  ]);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("AiChatService", () => {
  it("returns a natural-language answer and uses the configured default model", async () => {
    mocks.create.mockResolvedValue({
      choices: [{ message: { role: "assistant", content: "Olá! Como posso ajudar?" } }],
    });

    await expect(
      new AiChatService().sendMessage(
        { messages: [{ role: "user", content: "Oi" }] },
        "INSTRUCTOR"
      )
    ).resolves.toEqual({ message: "Olá! Como posso ajudar?" });

    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gpt-4o-mini",
        store: false,
        tools: [
          expect.objectContaining({
            type: "function",
            function: expect.objectContaining({ name: "searchStudent" }),
          }),
        ],
      })
    );
  });

  it("executes permitted tool calls and removes email addresses from provider context", async () => {
    mocks.create
      .mockResolvedValueOnce({
        choices: [{
          message: {
            role: "assistant",
            content: null,
            tool_calls: [{
              id: "call-1",
              type: "function",
              function: {
                name: "searchStudent",
                arguments: JSON.stringify({ query: "Ana" }),
              },
            }],
          },
        }],
      })
      .mockResolvedValueOnce({
        choices: [{ message: { role: "assistant", content: "Encontrei Ana." } }],
      });

    const result = await new AiChatService().sendMessage(
      { messages: [{ role: "user", content: "Encontre Ana" }] },
      "INSTRUCTOR"
    );

    expect(result).toEqual({ message: "Encontrei Ana." });
    expect(mocks.executeTool).toHaveBeenCalledWith(
      "searchStudent",
      { query: "Ana" },
      "INSTRUCTOR"
    );
    const secondRequestMessages = mocks.create.mock.calls[1][0].messages;
    const toolResult = secondRequestMessages.find(
      (message: { role: string }) => message.role === "tool"
    );
    expect(toolResult.content).toContain("Ana");
    expect(toolResult.content).not.toContain("email");
    expect(toolResult.content).not.toContain("ana@example.test");
  });

  it("rejects requests when the provider key is not configured", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");

    await expect(
      new AiChatService().sendMessage(
        { messages: [{ role: "user", content: "Oi" }] },
        "ADMIN"
      )
    ).rejects.toMatchObject({
      statusCode: 503,
      code: "AI_PROVIDER_NOT_CONFIGURED",
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("reports when OpenAI rejects the configured API key", async () => {
    mocks.create.mockRejectedValue(new mocks.APIError(401));

    await expect(
      new AiChatService().sendMessage(
        { messages: [{ role: "user", content: "Oi" }] },
        "ADMIN"
      )
    ).rejects.toMatchObject({
      statusCode: 503,
      code: "AI_PROVIDER_AUTH_ERROR",
    });
  });

  it("requires the latest conversation message to come from the user", async () => {
    await expect(
      new AiChatService().sendMessage(
        { messages: [{ role: "assistant", content: "Olá" }] },
        "ADMIN"
      )
    ).rejects.toThrow();
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
