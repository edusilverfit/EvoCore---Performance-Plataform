import jwt, { SignOptions } from "jsonwebtoken";

export class TokenService {
  static generateToken(payload: object) {
    const secret = process.env.JWT_SECRET;

    if (!secret) {
      throw new Error("JWT_SECRET não está configurado.");
    }

    return jwt.sign(payload, secret, {
      algorithm: "HS256",
      expiresIn: (process.env.JWT_EXPIRES_IN || "7d") as SignOptions["expiresIn"],
    });
  }

  static verifyToken(token: string) {
    const secret = process.env.JWT_SECRET;

    if (!secret) {
      throw new Error("JWT_SECRET não está configurado.");
    }

    return jwt.verify(token, secret, {
      algorithms: ["HS256"],
    });
  }
}
