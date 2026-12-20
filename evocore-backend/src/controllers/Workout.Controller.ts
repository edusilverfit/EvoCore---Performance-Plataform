import { Request, Response } from "express";
import { WorkoutService } from "../services/WorkoutService";
import { getAuthenticatedUserId } from "../utils/get-authenticated-user-id";

export class WorkoutController {
  private readonly service = new WorkoutService();

  create = async (req: Request, res: Response) => {
    const workout = await this.service.create(
      req.body,
      getAuthenticatedUserId(req),
      req.user?.role ?? "",
      req.tenant?.gymId ?? null
    );

    return res.status(201).json({
      success: true,
      data: workout,
    });
  };

  findAll = async (req: Request, res: Response) => {
    const workouts = await this.service.findAll(
      getAuthenticatedUserId(req),
      req.user?.role ?? "",
      req.tenant?.gymId ?? null
    );

    return res.json({
      success: true,
      data: workouts,
    });
  };

  findById = async (req: Request<{ id: string }>, res: Response) => {
    const workout = await this.service.findById(req.params.id, {
      id: getAuthenticatedUserId(req),
      role: req.user?.role ?? "",
      gymId: req.tenant?.gymId ?? null,
    });

    return res.json({
      success: true,
      data: workout,
    });
  };

  delete = async (req: Request<{ id: string }>, res: Response) => {
    await this.service.delete(req.params.id, {
      id: getAuthenticatedUserId(req),
      role: req.user?.role ?? "",
      gymId: req.tenant?.gymId ?? null,
    });

    return res.status(204).send();
  };
}
