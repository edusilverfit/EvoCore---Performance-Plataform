import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../errors/AppError";
import { AssessmentAppointmentService } from "../services/AssessmentAppointmentService";

const createAppointmentSchema = z.object({
  studentId: z.string().min(1),
  instructorId: z.string().min(1),
  scheduledAt: z.string().datetime(),
  durationMinutes: z.number().int().min(15).max(240).default(60),
  notes: z.string().trim().max(1000).optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(["COMPLETED", "CANCELLED"]),
});

const listQuerySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});

export class AssessmentAppointmentController {
  private readonly service = new AssessmentAppointmentService();

  list = async (req: Request, res: Response) => {
    const query = listQuerySchema.safeParse(req.query);
    if (!query.success) {
      throw new AppError("Período inválido para a agenda.", 400);
    }

    const appointments = await this.service.list(query.data.from, query.data.to, req.tenant?.gymId ?? null);
    return res.status(200).json({ success: true, data: appointments });
  };

  create = async (req: Request, res: Response) => {
    const parsed = createAppointmentSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError("Preencha os dados do agendamento corretamente.", 400);
    }
    if (!req.user?.id) {
      throw new AppError("Não autenticado.", 401);
    }

    const appointment = await this.service.create(parsed.data, req.user.id, req.tenant?.gymId ?? null);
    return res.status(201).json({ success: true, data: appointment });
  };

  updateStatus = async (req: Request<{ id: string }>, res: Response) => {
    const parsed = updateStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError("Status de agendamento inválido.", 400);
    }
    if (!req.user?.id) {
      throw new AppError("Não autenticado.", 401);
    }

    const appointment = await this.service.updateStatus(
      req.params.id,
      parsed.data.status,
      req.user.id,
      req.tenant?.gymId ?? null
    );
    return res.status(200).json({ success: true, data: appointment });
  };
}
