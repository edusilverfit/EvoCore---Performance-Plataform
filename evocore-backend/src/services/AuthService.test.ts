import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthService } from "./AuthService";

const mocks = vi.hoisted(() => ({
  findByEmail: vi.fn(),
  createUser: vi.fn(),
  hashPassword: vi.fn(),
  comparePassword: vi.fn(),
  createSession: vi.fn(),
}));

vi.mock("../repositories/UserRepository.js", () => ({
  UserRepository: class {
    findByEmail = mocks.findByEmail;
    create = mocks.createUser;
  },
}));

vi.mock("./PasswordService", () => ({
  PasswordService: {
    hash: mocks.hashPassword,
    compare: mocks.comparePassword,
  },
}));

vi.mock("./SessionService", () => ({
  SessionService: {
    create: mocks.createSession,
  },
}));

describe("AuthService", () => {
  const gymId = "gym-a";

  const activeUser = {
    id: "user-1",
    name: "Admin",
    email: "admin@example.test",
    role: "ADMIN",
    password: "hashed-password",
    active: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findByEmail.mockResolvedValue(activeUser);
    mocks.createUser.mockResolvedValue(activeUser);
    mocks.hashPassword.mockResolvedValue("hashed-password");
    mocks.comparePassword.mockResolvedValue(true);
    mocks.createSession.mockResolvedValue({ id: "session-1", token: "signed-token", expiresAt: new Date("2030-01-01T00:00:00.000Z") });
  });

  it("authenticates active users and returns a safe user plus token", async () => {
    const result = await new AuthService().login(
      activeUser.email,
      "plain-password"
    );

    expect(mocks.comparePassword).toHaveBeenCalledWith(
      "plain-password",
      activeUser.password
    );
    expect(mocks.createSession).toHaveBeenCalledWith({
      id: activeUser.id,
      role: activeUser.role,
    });
    expect(result).toEqual({
      user: {
        id: activeUser.id,
        name: activeUser.name,
        email: activeUser.email,
        role: activeUser.role,
      },
      token: "signed-token",
    });
    expect(result.user).not.toHaveProperty("password");
  });

  it("rejects unknown users and invalid passwords with 401", async () => {
    mocks.findByEmail.mockResolvedValue(null);

    await expect(
      new AuthService().login("missing@example.test", "password")
    ).rejects.toMatchObject({ statusCode: 401 });

    mocks.findByEmail.mockResolvedValue(activeUser);
    mocks.comparePassword.mockResolvedValue(false);

    await expect(
      new AuthService().login(activeUser.email, "wrong-password")
    ).rejects.toMatchObject({ statusCode: 401 });
    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it("blocks disabled accounts before checking the password", async () => {
    mocks.findByEmail.mockResolvedValue({
      ...activeUser,
      active: false,
    });

    await expect(
      new AuthService().login(activeUser.email, "plain-password")
    ).rejects.toMatchObject({ statusCode: 401, code: "INVALID_CREDENTIALS" });
    expect(mocks.comparePassword).not.toHaveBeenCalled();
  });

  it("hashes passwords before registering new users", async () => {
    mocks.findByEmail.mockResolvedValue(null);

    const result = await new AuthService().register({
      name: "New Admin",
      email: "new@example.test",
      password: "plain-password",
      role: "ADMIN",
    }, gymId);

    expect(mocks.hashPassword).toHaveBeenCalledWith("plain-password");
    expect(mocks.createUser).toHaveBeenCalledWith({
      name: "New Admin",
      email: "new@example.test",
      password: "hashed-password",
      role: "ADMIN",
    }, gymId);
    expect(result).toEqual({
      id: activeUser.id,
      name: activeUser.name,
      email: activeUser.email,
      role: activeUser.role,
      active: activeUser.active,
    });
    expect(result).not.toHaveProperty("password");
  });


  it("rejects staff registration without an authenticated gym context", async () => {
    await expect(
      new AuthService().register({
        name: "New Instructor",
        email: "instructor@example.test",
        password: "plain-password",
        role: "INSTRUCTOR",
      }, null)
    ).rejects.toMatchObject({ statusCode: 409, code: "GYM_CONTEXT_REQUIRED" });

    expect(mocks.findByEmail).not.toHaveBeenCalled();
    expect(mocks.createUser).not.toHaveBeenCalled();
  });

  it("rejects roles that cannot be assigned through the admin registration endpoint", async () => {
    mocks.findByEmail.mockResolvedValue(null);

    await expect(
      new AuthService().register({
        name: "New Student",
        email: "student@example.test",
        password: "plain-password",
        role: "STUDENT" as never,
      }, gymId)
    ).rejects.toMatchObject({ statusCode: 400, code: "INVALID_ROLE" });
    expect(mocks.createUser).not.toHaveBeenCalled();
  });

  it("rejects duplicate email addresses during registration", async () => {
    await expect(
      new AuthService().register({
        name: "Admin",
        email: activeUser.email,
        password: "plain-password",
        role: "ADMIN",
      }, gymId)
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "EMAIL_ALREADY_EXISTS",
    });
    expect(mocks.hashPassword).not.toHaveBeenCalled();
  });
});
