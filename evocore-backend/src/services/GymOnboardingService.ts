import { randomBytes } from "node:crypto";
import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";
import { PasswordService } from "./PasswordService";
import { SessionService } from "./SessionService";

export type CreateGymOwnerInput = {
  ownerName: string;
  email: string;
  password: string;
  gymName: string;
};

function createSlug(name: string) {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || "academia";
  return `${base}-${randomBytes(3).toString("hex")}`;
}

export class GymOnboardingService {
  async registerOwner(input: CreateGymOwnerInput) {
    const ownerName = input.ownerName.trim();
    const email = input.email.trim().toLowerCase();
    const gymName = input.gymName.trim();
    const password = input.password;

    if (ownerName.length < 3 || ownerName.length > 120) {
      throw new AppError("Informe um nome válido para o responsável.", 400, "INVALID_OWNER_NAME");
    }
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new AppError("Informe um e-mail válido.", 400, "INVALID_EMAIL");
    }
    if (Buffer.byteLength(password, "utf8") < 8 || Buffer.byteLength(password, "utf8") > 72) {
      throw new AppError("A senha deve conter entre 8 e 72 bytes.", 400, "INVALID_PASSWORD");
    }
    if (gymName.length < 2 || gymName.length > 120) {
      throw new AppError("Informe um nome válido para a academia.", 400, "INVALID_GYM_NAME");
    }

    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      throw new AppError("E-mail já cadastrado.", 409, "EMAIL_ALREADY_EXISTS");
    }

    const passwordHash = await PasswordService.hash(password);
    const gym = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: ownerName,
          email,
          password: passwordHash,
          role: "ADMIN",
        },
        select: { id: true, name: true, email: true, role: true, active: true },
      });

      return tx.gym.create({
        data: {
          name: gymName,
          slug: createSlug(gymName),
          users: { connect: { id: user.id } },
        },
        include: { users: { where: { id: user.id }, select: { id: true, name: true, email: true, role: true, active: true } } },
      });
    });

    const user = gym.users[0];
    const { token } = await SessionService.create({ id: user.id, role: user.role });
    return {
      user,
      gym: { id: gym.id, name: gym.name, slug: gym.slug },
      token,
    };
  }
}
