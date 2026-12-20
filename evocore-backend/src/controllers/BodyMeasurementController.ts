import { Request, Response } from "express";
import { BodyMeasurementService } from "../services/BodyMeasurementService";
import {
  assertAssessmentAccess,
  assertMeasurementAccess,
} from "../authorization/resource-access";
import { getAuthenticatedUserId } from "../utils/get-authenticated-user-id";
import { AppError } from "../errors/AppError";

function getActor(req: Request) {
  return {
    id: getAuthenticatedUserId(req),
    role: req.user?.role ?? "",
    gymId: req.tenant?.gymId ?? null,
  };
}

export class BodyMeasurementController {
  private readonly service = new BodyMeasurementService();

  create = async (req: Request, res: Response) => {
    if (typeof req.body?.assessmentId !== "string") {
      throw new AppError("Avaliação obrigatória.", 400, "VALIDATION_ERROR");
    }
    await assertAssessmentAccess(getActor(req), req.body.assessmentId);

    const result = await this.service.create(req.body, req.tenant?.gymId ?? null);
    return res.status(201).json({ success: true, data: result });
  };

  findByAssessment = async (
    req: Request<{ assessmentId: string }>,
    res: Response
  ) => {
    await assertAssessmentAccess(getActor(req), req.params.assessmentId);
    const measurement = await this.service.findByAssessment(req.params.assessmentId, req.tenant?.gymId ?? null);
    return res.status(200).json({ success: true, data: measurement });
  };

  update = async (req: Request<{ id: string }>, res: Response) => {
    await assertMeasurementAccess(getActor(req), req.params.id);
    const measurement = await this.service.update(req.params.id, req.body, req.tenant?.gymId ?? null);
    return res.status(200).json({ success: true, data: measurement });
  };

  delete = async (req: Request<{ id: string }>, res: Response) => {
    await assertMeasurementAccess(getActor(req), req.params.id);
    await this.service.delete(req.params.id, req.tenant?.gymId ?? null);
    return res.status(204).send();
  };
}
