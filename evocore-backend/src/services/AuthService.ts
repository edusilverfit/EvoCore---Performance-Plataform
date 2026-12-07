import { UserRepository } from "../repositories/UserRepository.js";
import { PasswordService } from "./PasswordService";
import { TokenService } from "./TokenService";
import { AppError } from "../errors/AppError";

export class AuthService {

  private repository =
    new UserRepository();

  async register(data: {
    name: string;
    email: string;
    password: string;
    role: "ADMIN" | "INSTRUCTOR";
  }) {

    const existingUser =
      await this.repository.findByEmail(data.email);

    if (existingUser) {
      throw new AppError("E-mail já cadastrado.", 409, "EMAIL_ALREADY_EXISTS");
    }

    const hashedPassword =
      await PasswordService.hash(data.password);

    const user =
      await this.repository.create({
        ...data,
        password: hashedPassword
      });

    return user;
  }

  async login(
    email: string,
    password: string
  ) {

    console.log("EMAIL RECEBIDO:", email);


    const user =
      await this.repository.findByEmail(email);

    if (!user) {
      throw new AppError("Credenciais inválidas", 401);
    }

    if (!user.active) {
      throw new AppError("Conta desativada", 403);
    }

    console.log("USUARIO ENCONTRADO:", !!user);

if (user) {
  console.log("EMAIL BANCO:", user.email);
}

    const validPassword =
      await PasswordService.compare(
        password,
        user.password
      );

    console.log("SENHA VALIDA:", validPassword);

    const token =
      TokenService.generateToken({
        id: user.id,
        role: user.role
      });

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role
      },
      token
    };
  }
}
