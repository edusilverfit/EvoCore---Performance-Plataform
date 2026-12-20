import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";

import { prisma } from "../lib/prisma";
import { TokenService } from "./TokenService";

export class SessionService {
  static async create(user: { id: string; role: string }) {
    const id = randomUUID();
    const token = TokenService.generateToken({
      id: user.id,
      role: user.role,
      sid: id,
    });
    const decoded = jwt.decode(token);

    if (!decoded || typeof decoded === "string" || typeof decoded.exp !== "number") {
      throw new Error("Não foi possível determinar a expiração da sessão.");
    }

    const expiresAt = new Date(decoded.exp * 1000);
    await prisma.userSession.create({
      data: { id, userId: user.id, expiresAt },
    });

    return { id, token, expiresAt };
  }

  static async revoke(sessionId: string, userId: string) {
    const result = await prisma.userSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result.count === 1;
  }

  static async revokeAll(userId: string) {
    const result = await prisma.userSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result.count;
  }
}
