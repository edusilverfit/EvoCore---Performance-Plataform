import express from "express";
import jwt from "jsonwebtoken";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAvailableTools: vi.fn(),
  executeTool: vi.fn(),
  sendMessage: vi.fn(),
  findUser: vi.fn(),
  findSession: vi.fn(),
  findInstructor: vi.fn(),
  findStudent: vi.fn(),
}));

vi.mock("../ai.service", () => ({
  AiService: class {
    getAvailableTools = mocks.getAvailableTools;
    executeTool = mocks.executeTool;
  },
}));

vi.mock("../services/ai-chat.service", () => ({
  AiChatService: class {
    sendMessage = mocks.sendMessage;
  },
}));

vi.mock("../../lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: mocks.findUser,
    },
    userSession: {
      findFirst: mocks.findSession,
    },
    instructor: { findUnique: mocks.findInstructor },
    student: { findUnique: mocks.findStudent },
  },
}));

import { aiRoutes } from "./ai.routes";
import { errorMiddleware } from "../../middlewares/error.middleware";
import { requestIdMiddleware } from "../../middlewares/request-id.middleware";

let server: Server;
let baseUrl: string;

function token(role: string) {
  mocks.findUser.mockResolvedValue({
    id: "user-1",
    role,
    active: true,
    gyms: role === "ADMIN" ? [{ id: "gym-1" }] : [],
  });

  return jwt.sign({ id: "user-1", role, sid: "session-user-1" }, process.env.JWT_SECRET!);
}

beforeEach(async () => {
  vi.stubEnv("JWT_SECRET", "test-secret-for-ai-routes");
  mocks.findUser.mockResolvedValue(null);
  mocks.findInstructor.mockResolvedValue({ gymId: "gym-1" });
  mocks.findStudent.mockResolvedValue({ gymId: "gym-1" });
  mocks.findSession.mockImplementation(async ({ where }: {
    where: {
      id: string;
      userId: string;
      revokedAt: Date | null;
      expiresAt: { gt: Date };
    };
  }) => (
    where.id === "session-user-1" &&
    where.userId === "user-1" &&
    where.revokedAt === null &&
    where.expiresAt.gt instanceof Date
      ? { id: where.id }
      : null
  ));
  mocks.getAvailableTools.mockReturnValue([
    { name: "searchStudent", description: "Searches students." },
  ]);
  mocks.executeTool.mockResolvedValue({ id: "student-1" });
  mocks.sendMessage.mockResolvedValue({ message: "Encontrei os dados solicitados." });

  const app = express();
  app.use(requestIdMiddleware);
  app.use(express.json());
  app.use("/ai", aiRoutes);
  app.use(errorMiddleware);
  server = await new Promise<Server>((resolve) => {
    const listeningServer = app.listen(0, () => resolve(listeningServer));
  });
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterEach(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  vi.unstubAllEnvs();
});

describe("AI routes", () => {
  it("requires authentication and blocks student roles", async () => {
    const unauthenticated = await fetch(`${baseUrl}/ai/tools`);
    expect(unauthenticated.status).toBe(401);

    const studentResponse = await fetch(`${baseUrl}/ai/tools`, {
      headers: { authorization: `Bearer ${token("STUDENT")}` },
    });
    expect(studentResponse.status).toBe(403);
  });

  it("lists available tools and dispatches authenticated tool calls", async () => {
    const listResponse = await fetch(`${baseUrl}/ai/tools`, {
      headers: { authorization: `Bearer ${token("ADMIN")}` },
    });
    expect(listResponse.status).toBe(200);
    expect((await listResponse.json()).data).toEqual([
      { name: "searchStudent", description: "Searches students." },
    ]);

    const executeResponse = await fetch(
      `${baseUrl}/ai/tools/searchStudent`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${token("INSTRUCTOR")}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ input: { query: "Ana" } }),
      }
    );
    expect(executeResponse.status).toBe(200);
    expect(mocks.executeTool).toHaveBeenCalledWith(
      "searchStudent",
      { query: "Ana" },
      "INSTRUCTOR"
    );
  });

  it("sends authenticated natural-language messages to the chat service", async () => {
    const response = await fetch(`${baseUrl}/ai/chat`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token("INSTRUCTOR")}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        messages: [{ role: "user", content: "Encontre Ana" }],
      }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      success: true,
      data: { message: "Encontrei os dados solicitados." },
    });
    expect(mocks.sendMessage).toHaveBeenCalledWith(
      { messages: [{ role: "user", content: "Encontre Ana" }] },
      "INSTRUCTOR"
    );
  });
});
