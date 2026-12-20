import { Request, Response } from "express";
import { EvolutionService } from "../services/EvolutionService";
import { getAuthenticatedUserId } from "../utils/get-authenticated-user-id";

function getActor(req: Request) {
  return {
    id: getAuthenticatedUserId(req),
    role: req.user?.role ?? "",
    gymId: req.tenant?.gymId ?? null,
  };
}

export class EvolutionController {
  private readonly service = new EvolutionService();

  getEvolution = async (req: Request<{ studentId: string }>, res: Response) => {
    const result = await this.service.getEvolution(req.params.studentId, getActor(req));
    return res.json({ success: true, data: result });
  };

  getSummary = async (req: Request<{ studentId: string }>, res: Response) => {
    const result = await this.service.getSummary(req.params.studentId, getActor(req));
    return res.json({ success: true, data: result });
  };

  getFrequency = async (req: Request<{ studentId: string }>, res: Response) => {
    const result = await this.service.getFrequency(req.params.studentId, getActor(req));
    return res.json({ success: true, data: result });
  };

  getDashboard = async (req: Request<{ studentId: string }>, res: Response) => {
    const result = await this.service.getDashboard(req.params.studentId, getActor(req));
    return res.json({ success: true, data: result });
  };
}
