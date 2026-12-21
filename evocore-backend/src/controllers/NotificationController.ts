import type { Request, Response } from "express";
import { AppError } from "../errors/AppError";
import { NotificationService } from "../services/NotificationService";

export class NotificationController {
  private readonly service = new NotificationService();

  list = async (req: Request, res: Response) => {
    if (!req.user) throw new AppError("Não autenticado.", 401);
    const result = await this.service.list(req.user.id, req.user.role, req.tenant?.gymId ?? null);
    return res.status(200).json({ success: true, data: result });
  };

  unreadCount = async (req: Request, res: Response) => {
    if (!req.user) throw new AppError("Não autenticado.", 401);
    const count = await this.service.unreadCount(req.user.id, req.user.role, req.tenant?.gymId ?? null);
    return res.status(200).json({ success: true, data: { count } });
  };

  markRead = async (req: Request<{ id: string }>, res: Response) => {
    if (!req.user) throw new AppError("Não autenticado.", 401);
    await this.service.markRead(req.user.id, req.params.id);
    return res.status(200).json({ success: true });
  };

  markAllRead = async (req: Request, res: Response) => {
    if (!req.user) throw new AppError("Não autenticado.", 401);
    await this.service.markAllRead(req.user.id);
    return res.status(200).json({ success: true });
  };
}
