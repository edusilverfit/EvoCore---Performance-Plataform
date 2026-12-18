import { Request, Response } from "express";
import { ExercisePerformanceService } from "../services/ExercisePerformanceService";

export class ExercisePerformanceController {
  private readonly service = new ExercisePerformanceService();

  record = async (req: Request<{ id: string }>, res: Response) => {
    const data = await this.service.record(req.params.id, req.body);
    return res.status(201).json({ success: true, data });
  };

  list = async (req: Request<{ id: string }>, res: Response) => {
    const data = await this.service.list(req.params.id);
    return res.status(200).json({ success: true, data });
  };
}
