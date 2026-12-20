import { Request, Response } from "express";
import { ExercisePerformanceService } from "../services/ExercisePerformanceService";
import { getAuthenticatedUserId } from "../utils/get-authenticated-user-id";

export class ExercisePerformanceController {
  private readonly service = new ExercisePerformanceService();

  record = async (req: Request<{ id: string }>, res: Response) => {
    const data = await this.service.record(req.params.id, req.body, {
      id: getAuthenticatedUserId(req),
      role: req.user?.role ?? "",
      gymId: req.tenant?.gymId ?? null,
    });
    return res.status(201).json({ success: true, data });
  };

  list = async (req: Request<{ id: string }>, res: Response) => {
    const data = await this.service.list(req.params.id, {
      id: getAuthenticatedUserId(req),
      role: req.user?.role ?? "",
      gymId: req.tenant?.gymId ?? null,
    });
    return res.status(200).json({ success: true, data });
  };
}
