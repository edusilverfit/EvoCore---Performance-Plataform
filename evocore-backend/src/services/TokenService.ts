import jwt, { SignOptions } from "jsonwebtoken";

export class TokenService {
  static generateToken(payload: object) {
    return jwt.sign(
      payload,
      process.env.JWT_SECRET!,
      {
        expiresIn: (process.env.JWT_EXPIRES_IN || "7d") as SignOptions["expiresIn"]
      }
    );
  }

  static verifyToken(token: string) {
    return jwt.verify(
      token,
      process.env.JWT_SECRET!
    );
  }
}