import { beforeEach, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";
import { SessionService } from "./SessionService";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  updateMany: vi.fn(),
  generateToken: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: { userSession: { create: mocks.create, updateMany: mocks.updateMany } },
}));
vi.mock("./TokenService", () => ({
  TokenService: { generateToken: mocks.generateToken },
}));

describe("SessionService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("JWT_SECRET", "test-secret");
    mocks.generateToken.mockImplementation((payload: object) =>
      jwt.sign(payload, "test-secret", { expiresIn: "7d" })
    );
    mocks.create.mockResolvedValue({});
    mocks.updateMany.mockResolvedValue({ count: 1 });
  });

  it("creates a persisted session and embeds its id in the JWT", async () => {
    const result = await SessionService.create({ id: "user-1", role: "ADMIN" });
    const decoded = jwt.verify(result.token, "test-secret") as jwt.JwtPayload;

    expect(decoded.id).toBe("user-1");
    expect(decoded.role).toBe("ADMIN");
    expect(decoded.sid).toBe(result.id);
    expect(result.expiresAt.getTime()).toBe(decoded.exp! * 1000);
    expect(mocks.create).toHaveBeenCalledWith({
      data: { id: result.id, userId: "user-1", expiresAt: result.expiresAt },
    });
  });

  it("revokes one session only for its owner", async () => {
    await expect(SessionService.revoke("session-1", "user-1")).resolves.toBe(true);
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { id: "session-1", userId: "user-1", revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it("revokes all active sessions for a user", async () => {
    mocks.updateMany.mockResolvedValue({ count: 3 });
    await expect(SessionService.revokeAll("user-1")).resolves.toBe(3);
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { userId: "user-1", revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });
});
