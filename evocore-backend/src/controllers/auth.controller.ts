import { Request, Response } from "express";
import { AuthService } from "../services/AuthService";

const service = new AuthService();

export class AuthController {

  async register(
    req: Request,
    res: Response
  ) {

    const user =
      await service.register(req.body);

    return res.status(201).json(user);
  }

  async login(
    req: Request,
    res: Response
  ) {

    const { email, password } = req.body;

    const result =
      await service.login(
        email,
        password
      );

    return res.json(result);
  }
}