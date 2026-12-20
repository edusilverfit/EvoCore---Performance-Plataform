import { Request, Response } from "express";
import { AssessmentService } from "../services/AssessmentService";
import { getAuthenticatedUserId } from "../utils/get-authenticated-user-id";

function getActor(req: Request) {
  return {
    id: getAuthenticatedUserId(req),
    role: req.user?.role ?? "",
    gymId: req.tenant?.gymId ?? null,
  };
}

export class AssessmentController {
  private readonly service = new AssessmentService();

  create = async (req: Request, res: Response) => {
    const assessment = await this.service.create(req.body, getActor(req));
    return res.status(201).json({ success: true, data: assessment });
  };

  findByStudent = async (req: Request<{ studentId: string }>, res: Response) => {
    const assessments = await this.service.findByStudent(req.params.studentId, getActor(req));
    return res.status(200).json({ success: true, data: assessments });
  };

  findById = async (req: Request<{ id: string }>, res: Response) => {
    const assessment = await this.service.findById(req.params.id, getActor(req));
    return res.status(200).json({ success: true, data: assessment });
  };

  delete = async (req: Request<{ id: string }>, res: Response) => {
    await this.service.delete(req.params.id, getActor(req));
    return res.status(204).send();
  };
}
