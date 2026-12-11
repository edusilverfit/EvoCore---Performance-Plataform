import { Request, Response } from "express";

import { acceptInstructorInvitationSchema } from "../validators/accept-instructor-invitation.validator";
import { acceptInstructorInvitation } from "../services/accept-instructor-invitation.service";

export class InstructorInvitationController {
  static async accept(req: Request, res: Response) {
    const data = acceptInstructorInvitationSchema.parse(req.body);

    const user = await acceptInstructorInvitation(data);

    return res.status(200).json({
      success: true,
      message: "Conta ativada com sucesso! Você já pode acessar o EvoCore.",
      data: user,
    });
  }
}