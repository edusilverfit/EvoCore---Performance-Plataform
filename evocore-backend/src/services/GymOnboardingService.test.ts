import { beforeEach, describe, expect, it, vi } from "vitest";
import { GymOnboardingService } from "./GymOnboardingService";

const mocks = vi.hoisted(() => ({
  findUser: vi.fn(),
  createUser: vi.fn(),
  createGym: vi.fn(),
  transaction: vi.fn(),
  hash: vi.fn(),
  createSession: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: { user: { findUnique: mocks.findUser }, $transaction: mocks.transaction },
}));
vi.mock("./PasswordService", () => ({ PasswordService: { hash: mocks.hash } }));
vi.mock("./SessionService", () => ({ SessionService: { create: mocks.createSession } }));

describe("GymOnboardingService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findUser.mockResolvedValue(null);
    mocks.hash.mockResolvedValue("hashed-password");
    mocks.createSession.mockResolvedValue({ id: "session-1", token: "signed-token", expiresAt: new Date("2030-01-01T00:00:00.000Z") });
    mocks.createUser.mockResolvedValue({ id: "owner-1", name: "Owner Name", email: "owner@example.test", role: "ADMIN", active: true });
    mocks.createGym.mockImplementation(async ({ data }: { data: { name: string; slug: string } }) => ({
      id: "gym-1", name: data.name, slug: data.slug,
      users: [{ id: "owner-1", name: "Owner Name", email: "owner@example.test", role: "ADMIN", active: true }],
    }));
    mocks.transaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) => callback({
      user: { create: mocks.createUser }, gym: { create: mocks.createGym },
    }));
  });

  it("creates an admin owner and gym atomically and returns a session", async () => {
    const result = await new GymOnboardingService().registerOwner({
      ownerName: "Owner Name", email: " OWNER@EXAMPLE.TEST ", password: "strong-password", gymName: "Academia São Paulo",
    });
    expect(mocks.hash).toHaveBeenCalledWith("strong-password");
    expect(mocks.createUser).toHaveBeenCalledWith({
      data: { name: "Owner Name", email: "owner@example.test", password: "hashed-password", role: "ADMIN" },
      select: { id: true, name: true, email: true, role: true, active: true },
    });
    expect(mocks.createGym).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ name: "Academia São Paulo", users: { connect: { id: "owner-1" } } }),
    }));
    expect(result).toMatchObject({ user: { id: "owner-1", role: "ADMIN" }, gym: { id: "gym-1", name: "Academia São Paulo" }, token: "signed-token" });
    expect(result.user).not.toHaveProperty("password");
    expect(mocks.createSession).toHaveBeenCalledWith({ id: "owner-1", role: "ADMIN" });
  });

  it("rejects an email already registered before creating records", async () => {
    mocks.findUser.mockResolvedValue({ id: "existing-user" });
    await expect(new GymOnboardingService().registerOwner({
      ownerName: "Owner Name", email: "owner@example.test", password: "strong-password", gymName: "Academia",
    })).rejects.toMatchObject({ statusCode: 409, code: "EMAIL_ALREADY_EXISTS" });
    expect(mocks.hash).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects invalid password lengths", async () => {
    await expect(new GymOnboardingService().registerOwner({
      ownerName: "Owner Name", email: "owner@example.test", password: "short", gymName: "Academia",
    })).rejects.toMatchObject({ statusCode: 400, code: "INVALID_PASSWORD" });
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});