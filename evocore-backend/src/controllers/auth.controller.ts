import { Request, Response } from "express";
import { AuthService } from "../services/AuthService";
import { createStudentService } from "../services/student/create-student.service";
import { registerStudentSchema } from "../validators/auth.validator";
import { TokenService } from "../services/TokenService";

const service = new AuthService();

export class AuthController {
  async register(req: Request, res: Response) {
    const user = await service.register(req.body);
    return res.status(201).json(user);
  }

  async registerStudent(req: Request, res: Response) {
    const data = registerStudentSchema.parse(req.body);
    const { user, qrCode } = await createStudentService(data, null);
    const token = TokenService.generateToken({
      id: user.id,
      role: user.role,
    });

    return res.status(201).json({
      success: true,
      data: { user, token, qrCode },
    });
  }

  async login(req: Request, res: Response) {
    const { email, password } = req.body;
    const result = await service.login(email, password);
    return res.json(result);
  }

  async listGyms(req: Request, res: Response) {
    const gyms = await service.listGyms(req.user!.id);
    return res.json({ success: true, data: gyms });
  }
}
