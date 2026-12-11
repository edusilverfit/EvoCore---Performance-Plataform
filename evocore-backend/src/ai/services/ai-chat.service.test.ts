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
  vi.clearAllMocks();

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


  it("uses a configured model after trimming whitespace", async () => {
  vi.stubEnv("OPENAI_MODEL", "  gpt-4.1  ");

  mocks.create.mockResolvedValue({
    choices: [{ message: { role: "assistant", content: "Resposta." } }],
  });

  await new AiChatService().sendMessage(
    { messages: [{ role: "user", content: "Oi" }] },
    "ADMIN"
  );

  expect(mocks.create).toHaveBeenCalledWith(
    expect.objectContaining({ model: "gpt-4.1" })
  );
});

it("reports when the OpenAI rate limit is reached", async () => {
  mocks.create.mockRejectedValue(new mocks.APIError(429));

  await expect(
    new AiChatService().sendMessage(
      { messages: [{ role: "user", content: "Oi" }] },
      "ADMIN"
    )
  ).rejects.toMatchObject({
    statusCode: 503,
    code: "AI_PROVIDER_RATE_LIMITED",
  });
});

it("reports generic OpenAI API errors", async () => {
  mocks.create.mockRejectedValue(new mocks.APIError(500));

  await expect(
    new AiChatService().sendMessage(
      { messages: [{ role: "user", content: "Oi" }] },
      "ADMIN"
    )
  ).rejects.toMatchObject({
    statusCode: 502,
    code: "AI_PROVIDER_ERROR",
  });
});

it("rethrows errors that are not OpenAI API errors", async () => {
  mocks.create.mockRejectedValue(new Error("Network failure"));

  await expect(
    new AiChatService().sendMessage(
      { messages: [{ role: "user", content: "Oi" }] },
      "ADMIN"
    )
  ).rejects.toThrow("Network failure");
});

it("reports when the provider returns no choices", async () => {
  mocks.create.mockResolvedValue({ choices: [] });

  await expect(
    new AiChatService().sendMessage(
      { messages: [{ role: "user", content: "Oi" }] },
      "ADMIN"
    )
  ).rejects.toMatchObject({
    statusCode: 502,
    code: "AI_EMPTY_RESPONSE",
  });
});

it("reports when the assistant returns empty content", async () => {
  mocks.create.mockResolvedValue({
    choices: [{ message: { role: "assistant", content: "   " } }],
  });

  await expect(
    new AiChatService().sendMessage(
      { messages: [{ role: "user", content: "Oi" }] },
      "ADMIN"
    )
  ).rejects.toMatchObject({
    statusCode: 502,
    code: "AI_EMPTY_RESPONSE",
  });
});

it("rejects invalid tool arguments", async () => {
  mocks.create.mockResolvedValue({
    choices: [{
      message: {
        role: "assistant",
        content: null,
        tool_calls: [{
          id: "call-invalid",
          type: "function",
          function: {
            name: "searchStudent",
            arguments: "{invalid-json",
          },
        }],
      },
    }],
  });

  await expect(
    new AiChatService().sendMessage(
      { messages: [{ role: "user", content: "Busque um aluno" }] },
      "ADMIN"
    )
  ).rejects.toMatchObject({
    statusCode: 502,
    code: "AI_INVALID_TOOL_ARGUMENTS",
  });

  expect(mocks.executeTool).not.toHaveBeenCalled();
});

it("rejects when the tool call limit is exceeded", async () => {
  const toolCall = (id: string) => ({
    id,
    type: "function" as const,
    function: {
      name: "searchStudent",
      arguments: JSON.stringify({ query: "Ana" }),
    },
  });

  mocks.create
    .mockResolvedValueOnce({
      choices: [{
        message: {
          role: "assistant",
          content: null,
          tool_calls: Array.from({ length: 5 }, (_, index) =>
            toolCall(`call-${index}`)
          ),
        },
      }],
    })
    .mockResolvedValueOnce({
      choices: [{
        message: {
          role: "assistant",
          content: null,
          tool_calls: [toolCall("call-6")],
        },
      }],
    });

  await expect(
    new AiChatService().sendMessage(
      { messages: [{ role: "user", content: "Busque alunos" }] },
      "ADMIN"
    )
  ).rejects.toMatchObject({
    statusCode: 502,
    code: "AI_TOOL_CALL_LIMIT",
  });

  expect(mocks.executeTool).toHaveBeenCalledTimes(5);
});

it("rejects when the tool result is too large", async () => {
  mocks.executeTool.mockResolvedValue("x".repeat(20001));

  mocks.create.mockResolvedValue({
    choices: [{
      message: {
        role: "assistant",
        content: null,
        tool_calls: [{
          id: "call-large",
          type: "function",
          function: {
            name: "searchStudent",
            arguments: JSON.stringify({ query: "Ana" }),
          },
        }],
      },
    }],
  });

  await expect(
    new AiChatService().sendMessage(
      { messages: [{ role: "user", content: "Busque Ana" }] },
      "ADMIN"
    )
  ).rejects.toMatchObject({
    statusCode: 502,
    code: "AI_TOOL_RESULT_TOO_LARGE",
  });
});

it("removes nested email fields and serializes dates in tool results", async () => {
  const date = new Date("2026-01-15T10:00:00.000Z");

  mocks.executeTool.mockResolvedValue({
    student: {
      name: "Ana",
      email: "ana@example.test",
      createdAt: date,
      notes: null,
    },
    contacts: [
      {
        name: "João",
        Email: "joao@example.test",
      },
    ],
  });

  mocks.create
    .mockResolvedValueOnce({
      choices: [{
        message: {
          role: "assistant",
          content: null,
          tool_calls: [{
            id: "call-nested",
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
      choices: [{
        message: { role: "assistant", content: "Consulta concluída." },
      }],
    });

  await new AiChatService().sendMessage(
    { messages: [{ role: "user", content: "Busque Ana" }] },
    "ADMIN"
  );

  const secondRequestMessages = mocks.create.mock.calls[1][0].messages;
  const toolResult = secondRequestMessages.find(
    (message: { role: string }) => message.role === "tool"
  );

  expect(toolResult.content).toContain("2026-01-15T10:00:00.000Z");
  expect(toolResult.content).toContain("Ana");
  expect(toolResult.content).not.toContain("email");
  expect(toolResult.content).not.toContain("Email");
  expect(toolResult.content).not.toContain("example.test");
  expect(toolResult.content).toContain('"notes":null');
});

it("ignores non-function tool calls", async () => {
  mocks.create
    .mockResolvedValueOnce({
      choices: [{
        message: {
          role: "assistant",
          content: null,
          tool_calls: [{
            id: "call-custom",
            type: "custom",
          }],
        },
      }],
    } as never)
    .mockResolvedValueOnce({
      choices: [{
        message: { role: "assistant", content: "Resposta final." },
      }],
    });

  await expect(
    new AiChatService().sendMessage(
      { messages: [{ role: "user", content: "Oi" }] },
      "ADMIN"
    )
  ).resolves.toEqual({ message: "Resposta final." });

  expect(mocks.executeTool).not.toHaveBeenCalled();
});

it("rejects when the provider exceeds the tool round limit", async () => {
  mocks.create.mockResolvedValue({
    choices: [{
      message: {
        role: "assistant",
        content: null,
        tool_calls: [{
          id: "call-round",
          type: "function",
          function: {
            name: "searchStudent",
            arguments: JSON.stringify({ query: "Ana" }),
          },
        }],
      },
    }],
  });

  await expect(
    new AiChatService().sendMessage(
      { messages: [{ role: "user", content: "Busque Ana" }] },
      "ADMIN"
    )
  ).rejects.toMatchObject({
    statusCode: 502,
    code: "AI_TOOL_ROUND_LIMIT",
  });

  expect(mocks.create).toHaveBeenCalledTimes(5);
  expect(mocks.executeTool).toHaveBeenCalledTimes(5);
});

it("supports tool schemas without required properties", async () => {
  mocks.getAvailableTools.mockReturnValue([
    {
      name: "listStudents",
      description: "Lista alunos.",
      inputSchema: {
        type: "object" as const,
        properties: {
          active: { type: "boolean" },
        },
        additionalProperties: false,
      },
    },
  ]);

  mocks.create.mockResolvedValue({
    choices: [{
      message: {
        role: "assistant",
        content: "Encontrei os alunos.",
      },
    }],
  });

  await new AiChatService().sendMessage(
    { messages: [{ role: "user", content: "Liste os alunos" }] },
    "ADMIN"
  );

  expect(mocks.create).toHaveBeenCalledWith(
    expect.objectContaining({
      tools: [
        expect.objectContaining({
          function: expect.objectContaining({
            name: "listStudents",
            parameters: expect.objectContaining({
              properties: {
                active: { type: "boolean" },
              },
            }),
          }),
        }),
      ],
    })
  );

  const parameters = mocks.create.mock.calls[0][0].tools[0].function.parameters;

  expect(parameters).not.toHaveProperty("required");
});
});
