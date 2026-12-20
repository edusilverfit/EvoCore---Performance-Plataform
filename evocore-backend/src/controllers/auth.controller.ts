import { Request, Response } from "express";
import { AuthService } from "../services/AuthService";
import { registerPublicStudentService } from "../services/student/register-public-student.service";
import { loginSchema, registerStudentSchema } from "../validators/auth.validator";
import { SessionService } from "../services/SessionService";
import { GymOnboardingService } from "../services/GymOnboardingService";
import { AppError } from "../errors/AppError";
import { PasswordRecoveryService } from "../services/PasswordRecoveryService";
import {
  registerGymOwnerSchema,
  requestPasswordResetSchema,
  resetPasswordSchema,
} from "../validators/auth.validator";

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

  async requestPasswordReset(req: Request, res: Response) {
    const { email } = requestPasswordResetSchema.parse(req.body);
    await PasswordRecoveryService.requestPasswordReset(email);

    // The response intentionally does not disclose whether an account exists.
    return res.status(200).json({
      success: true,
      message: "Se o endereço estiver cadastrado, você receberá instruções para redefinir sua senha.",
    });
  }

  async resetPassword(req: Request, res: Response) {
    const { token, newPassword } = resetPasswordSchema.parse(req.body);
    await PasswordRecoveryService.resetPassword(token, newPassword);

    return res.status(200).json({
      success: true,
      message: "Senha redefinida com sucesso. Entre novamente com sua nova senha.",
    });
  }

  async logout(req: Request, res: Response) {
    const user = req.user;
    if (!user?.sessionId) {
      throw new AppError("Sessão não autenticada.", 401, "AUTHENTICATION_REQUIRED");
    }

    // Keep the response identical even when a concurrent logout already revoked it.
    await SessionService.revoke(user.sessionId, user.id);
    return res.status(200).json({ success: true });
  }

  async logoutAll(req: Request, res: Response) {
    const user = req.user;
    if (!user?.id) {
      throw new AppError("Sessão não autenticada.", 401, "AUTHENTICATION_REQUIRED");
    }

    // Revoke every active session, including the current one.
    await SessionService.revokeAll(user.id);
    return res.status(200).json({ success: true });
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
