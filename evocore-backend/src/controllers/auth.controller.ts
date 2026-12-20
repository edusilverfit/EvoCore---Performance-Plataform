import { Request, Response } from "express";
import { AuthService } from "../services/AuthService";
import { registerPublicStudentService } from "../services/student/register-public-student.service";
import { loginSchema, registerStudentSchema } from "../validators/auth.validator";
import { SessionService } from "../services/SessionService";
import { GymOnboardingService } from "../services/GymOnboardingService";
import { registerGymOwnerSchema } from "../validators/auth.validator";

const service = new AuthService();
const gymOnboardingService = new GymOnboardingService();

export class AuthController {
  async registerGymOwner(req: Request, res: Response) {
    const data = registerGymOwnerSchema.parse(req.body);
    const result = await gymOnboardingService.registerOwner(data);
    return res.status(201).json({ success: true, data: result });
  }


  async register(
    req: Request,
    res: Response
  ) {
    const user = await service.register(req.body);
    return res.status(201).json(user);
  }

  async registerStudent(
    req: Request,
    res: Response
  ) {
    const data = registerStudentSchema.parse(req.body);
    const { user, qrCode, enrollmentId, initialPaymentId } = await registerPublicStudentService(data);
    const { token } = await SessionService.create({
      id: user.id,
      role: user.role,
    });

    return res.status(201).json({
      success: true,
      data: {
        user,
        token,
        qrCode,
        enrollmentId,
        initialPaymentId,
      },
    });
  }

  async login(
    req: Request,
    res: Response
  ) {
    const { email, password } = loginSchema.parse(req.body);
    const result = await service.login(email, password);
    return res.json(result);
  }
}
