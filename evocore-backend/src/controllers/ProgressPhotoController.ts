import { Request, Response } from "express";

import { ProgressPhotoService } from "../services/ProgressPhotoService";
import { UploadService } from "../services/UploadService";
import {
  assertAssessmentAccess,
  assertProgressPhotoAccess,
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

export class ProgressPhotoController {
  private readonly service = new ProgressPhotoService();
  private readonly uploadService = new UploadService();

  create = async (req: Request, res: Response) => {
    const { assessmentId, notes } = req.body ?? {};
    if (typeof assessmentId !== "string") {
      throw new AppError("Avaliação obrigatória.", 400, "VALIDATION_ERROR");
    }

    // Authorize before forwarding private images to the external storage provider.
    await assertAssessmentAccess(getActor(req), assessmentId);

    const files = req.files as {
      [fieldname: string]: Express.Multer.File[];
    };

    let frontPhotoUrl: string | null = null;
    let leftSidePhotoUrl: string | null = null;
    let rightSidePhotoUrl: string | null = null;
    let backPhotoUrl: string | null = null;

    if (files?.frontPhoto?.[0]) {
      const result = await this.uploadService.uploadImage(files.frontPhoto[0].buffer) as { secure_url: string };
      frontPhotoUrl = result.secure_url;
    }

    if (files?.leftSidePhoto?.[0]) {
      const result = await this.uploadService.uploadImage(files.leftSidePhoto[0].buffer) as { secure_url: string };
      leftSidePhotoUrl = result.secure_url;
    }

    if (files?.rightSidePhoto?.[0]) {
      const result = await this.uploadService.uploadImage(files.rightSidePhoto[0].buffer) as { secure_url: string };
      rightSidePhotoUrl = result.secure_url;
    }

    if (files?.backPhoto?.[0]) {
      const result = await this.uploadService.uploadImage(files.backPhoto[0].buffer) as { secure_url: string };
      backPhotoUrl = result.secure_url;
    }

    const progressPhoto = await this.service.create({
      assessmentId,
      notes,
      frontPhotoUrl,
      leftSidePhotoUrl,
      rightSidePhotoUrl,
      backPhotoUrl,
    }, req.tenant?.gymId ?? null);

    return res.status(201).json({ success: true, data: progressPhoto });
  };

  findByAssessment = async (
    req: Request<{ assessmentId: string }>,
    res: Response
  ) => {
    await assertAssessmentAccess(getActor(req), req.params.assessmentId);
    const progressPhoto = await this.service.findByAssessment(req.params.assessmentId, req.tenant?.gymId ?? null);
    return res.status(200).json({ success: true, data: progressPhoto });
  };

  update = async (req: Request<{ id: string }>, res: Response) => {
    await assertProgressPhotoAccess(getActor(req), req.params.id);
    const progressPhoto = await this.service.update(req.params.id, req.body, req.tenant?.gymId ?? null);
    return res.status(200).json({ success: true, data: progressPhoto });
  };

  delete = async (req: Request<{ id: string }>, res: Response) => {
    await assertProgressPhotoAccess(getActor(req), req.params.id);
    await this.service.delete(req.params.id, req.tenant?.gymId ?? null);
    return res.status(204).send();
  };
}
