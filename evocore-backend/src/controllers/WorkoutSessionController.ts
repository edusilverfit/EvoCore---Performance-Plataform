import { Request, Response } from "express";
import { WorkoutSessionService } from "../services/WorkoutSessionService";
import { getAuthenticatedUserId } from "../utils/get-authenticated-user-id";

export class WorkoutSessionController {
  private readonly service = new WorkoutSessionService();

  schedule = async (req: Request<{ workoutId: string }>, res: Response) => {
    const data = await this.service.schedule(
      req.params.workoutId,
      req.body?.scheduledAt,
      { id: getAuthenticatedUserId(req), role: req.user?.role ?? "", gymId: req.tenant?.gymId ?? null },
      req.body?.notes
    );
    return res.status(201).json({ success: true, data });
  };

  list = async (req: Request<{ workoutId: string }>, res: Response) => {
    const data = await this.service.list(req.params.workoutId, {
      id: getAuthenticatedUserId(req),
      role: req.user?.role ?? "",
      gymId: req.tenant?.gymId ?? null,
    });
    return res.status(200).json({ success: true, data });
  };

  start = async (req: Request<{ sessionId: string }>, res: Response) => {
    const data = await this.service.start(req.params.sessionId, {
      id: getAuthenticatedUserId(req),
      role: req.user?.role ?? "",
      gymId: req.tenant?.gymId ?? null,
    });
    return res.status(200).json({ success: true, data });
  };

  complete = async (req: Request<{ sessionId: string }>, res: Response) => {
    const data = await this.service.complete(
      req.params.sessionId,
      req.body?.results,
      { id: getAuthenticatedUserId(req), role: req.user?.role ?? "", gymId: req.tenant?.gymId ?? null },
      req.body?.notes
    );
    return res.status(200).json({ success: true, data });
  };
}
