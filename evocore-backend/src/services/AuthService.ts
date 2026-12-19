import { UserRepository } from "../repositories/UserRepository.js";
import { PasswordService } from "./PasswordService";
import { TokenService } from "./TokenService";
import { AppError } from "../errors/AppError";
import { prisma } from "../lib/prisma";

export class AuthService {
  private repository = new UserRepository();

  async listGyms(userId: string) {
    return prisma.gymMembership.findMany({
      where: {
        userId,
        status: "ACTIVE",
        gym: { active: true },
      },
      select: {
        id: true,
        role: true,
        gym: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async register(data: {
    name: string;
    email: string;
    password: string;
    role: "ADMIN" | "INSTRUCTOR";
  }) {
    const name = typeof data?.name === "string" ? data.name.trim() : "";
    const email = typeof data?.email === "string" ? data.email.trim().toLowerCase() : "";
    const password = typeof data?.password === "string" ? data.password : "";
    const role = data?.role;

    if (!name || name.length > 120) {
      throw new AppError("Informe um nome válido.", 400, "INVALID_NAME");
    }
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new AppError("Informe um e-mail válido.", 400, "INVALID_EMAIL");
    }
    if (Buffer.byteLength(password, "utf8") < 8 || Buffer.byteLength(password, "utf8") > 72) {
      throw new AppError(
        "A senha deve conter entre 8 e 72 bytes.",
        400,
        "INVALID_PASSWORD"
      );
    }
    if (role !== "ADMIN" && role !== "INSTRUCTOR") {
      throw new AppError("Perfil de usuário inválido.", 400, "INVALID_ROLE");
    }

    const existingUser = await this.repository.findByEmail(email);
    if (existingUser) {
      throw new AppError(
        "E-mail já cadastrado.",
        409,
        "EMAIL_ALREADY_EXISTS"
      );
    }

    const hashedPassword = await PasswordService.hash(password);
    const user = await this.repository.create({
      name,
      email,
      password: hashedPassword,
      role,
    });

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      active: user.active,
    };
  }

  async login(email: string, password: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.repository.findByEmail(normalizedEmail);

    if (!user || !user.active) {
      throw new AppError("Credenciais inválidas", 401, "INVALID_CREDENTIALS");
    }

    const validPassword = await PasswordService.compare(
      password,
      user.password
    );

    if (!validPassword) {
      throw new AppError("Credenciais inválidas", 401, "INVALID_CREDENTIALS");
    }

    const token = TokenService.generateToken({
      id: user.id,
      role: user.role,
    });

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      token,
    };
  }
}
