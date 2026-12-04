import OpenAI from "openai";
import { z } from "zod";
import { AppError } from "../../errors/AppError";
import { AiService } from "../ai.service";
import { assistantSystemPrompt } from "../prompts/assistant.prompt";

type ChatCompletionMessageParam = OpenAI.ChatCompletionMessageParam;
type ChatCompletionTool = OpenAI.ChatCompletionTool;

const MAX_MESSAGES = 20;
const MAX_MESSAGE_LENGTH = 4000;
const MAX_TOOL_CALLS = 5;
const MAX_TOOL_ROUNDS = 5;
const MAX_TOOL_RESULT_LENGTH = 20000;

const chatInputSchema = z
  .object({
    messages: z
      .array(
        z
          .object({
            role: z.enum(["user", "assistant"]),
            content: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH),
          })
          .strict()
      )
      .min(1)
      .max(MAX_MESSAGES)
      .refine((messages) => messages[messages.length - 1]?.role === "user", {
        message: "A última mensagem precisa ser do usuário.",
      }),
  })
  .strict();

type AiRole = "ADMIN" | "INSTRUCTOR";

function copySchemaForProvider(
  schema: {
    type: "object";
    properties: Record<string, unknown>;
    required?: readonly string[];
    additionalProperties: boolean;
  }
): Record<string, unknown> {
  return {
    ...schema,
    properties: { ...schema.properties },
    ...(schema.required ? { required: [...schema.required] } : {}),
  };
}

function removeEmailFields(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(removeEmailFields);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).flatMap(([key, nestedValue]) =>
        key.toLowerCase() === "email"
          ? []
          : [[key, removeEmailFields(nestedValue)]]
      )
    );
  }
  return value;
}

function serializeToolResult(result: unknown) {
  const content = JSON.stringify(removeEmailFields(result));
  if (!content || content.length > MAX_TOOL_RESULT_LENGTH) {
    throw new AppError(
      "O resultado da consulta é grande demais para o chat.",
      502,
      "AI_TOOL_RESULT_TOO_LARGE"
    );
  }
  return content;
}

export class AiChatService {
  private readonly toolsService = new AiService();

  async sendMessage(input: unknown, role: AiRole) {
    const { messages } = chatInputSchema.parse(input);
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new AppError(
        "O provedor de IA não está configurado.",
        503,
        "AI_PROVIDER_NOT_CONFIGURED"
      );
    }

    const client = new OpenAI({
      apiKey,
      timeout: 30000,
      maxRetries: 1,
    });
    const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
    const availableTools = this.toolsService.getAvailableTools(role);
    const providerTools: ChatCompletionTool[] = availableTools.map((tool) => ({
      type: "function",
      function: {
        name: tool.name,
        description: tool.description,
        parameters: copySchemaForProvider(tool.inputSchema),
      },
    }));
    const providerMessages: ChatCompletionMessageParam[] = [
      { role: "system", content: assistantSystemPrompt },
      ...messages,
    ];
    let toolCallsMade = 0;

    for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
      let completion;
      try {
        completion = await client.chat.completions.create({
          model,
          messages: providerMessages,
          tools: providerTools,
          tool_choice: "auto",
          parallel_tool_calls: false,
          max_completion_tokens: 800,
          temperature: 0.2,
          store: false,
        });
      } catch (error) {
        if (error instanceof OpenAI.APIError) {
          if (error.status === 401) {
            throw new AppError(
              "A chave da OpenAI configurada foi recusada. Verifique OPENAI_API_KEY no backend.",
              503,
              "AI_PROVIDER_AUTH_ERROR"
            );
          }
          if (error.status === 429) {
            throw new AppError(
              "A cota ou o limite de solicitações da OpenAI foi atingido.",
              503,
              "AI_PROVIDER_RATE_LIMITED"
            );
          }
          throw new AppError(
            "Não foi possível obter uma resposta do provedor de IA.",
            502,
            "AI_PROVIDER_ERROR"
          );
        }
        throw error;
      }

      const assistantMessage = completion.choices[0]?.message;
      if (!assistantMessage) {
        throw new AppError(
          "O provedor de IA retornou uma resposta vazia.",
          502,
          "AI_EMPTY_RESPONSE"
        );
      }

      const toolCalls = assistantMessage.tool_calls ?? [];
      if (toolCalls.length === 0) {
        const answer = assistantMessage.content?.trim();
        if (!answer) {
          throw new AppError(
            "O provedor de IA retornou uma resposta vazia.",
            502,
            "AI_EMPTY_RESPONSE"
          );
        }
        return { message: answer };
      }

      toolCallsMade += toolCalls.length;
      if (toolCallsMade > MAX_TOOL_CALLS) {
        throw new AppError(
          "O chat excedeu o limite de consultas por mensagem.",
          502,
          "AI_TOOL_CALL_LIMIT"
        );
      }

      providerMessages.push(assistantMessage);
      for (const toolCall of toolCalls) {
        if (toolCall.type !== "function") continue;

        let toolInput: unknown;
        try {
          toolInput = JSON.parse(toolCall.function.arguments);
        } catch {
          throw new AppError(
            "O provedor de IA gerou argumentos inválidos para uma consulta.",
            502,
            "AI_INVALID_TOOL_ARGUMENTS"
          );
        }

        const result = await this.toolsService.executeTool(
          toolCall.function.name,
          toolInput,
          role
        );
        providerMessages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: serializeToolResult(result),
        });
      }
    }

    throw new AppError(
      "O provedor de IA não concluiu a resposta dentro do limite de consultas.",
      502,
      "AI_TOOL_ROUND_LIMIT"
    );
  }
}
