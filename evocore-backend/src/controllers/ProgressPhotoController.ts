import { Request, Response } from "express";

import { ProgressPhotoService } from "../services/ProgressPhotoService";
import { UploadService } from "../services/UploadService";

export class ProgressPhotoController {

  private readonly service =
    new ProgressPhotoService();

  private readonly uploadService =
    new UploadService();

  create = async (
    req: Request,
    res: Response
  ) => {

    const {
      assessmentId,
      notes
    } = req.body;

    const files =
      req.files as {
        [fieldname: string]:
          Express.Multer.File[];
      };

    let frontPhotoUrl: string | null = null;
    let leftSidePhotoUrl: string | null = null;
    let rightSidePhotoUrl: string | null = null;
    let backPhotoUrl: string | null = null;

    if (files?.frontPhoto?.[0]) {

      const uploadResult: any =
        await this.uploadService.uploadImage(
          files.frontPhoto[0].buffer
        );

      frontPhotoUrl =
        uploadResult.secure_url;
    }

    if (files?.leftSidePhoto?.[0]) {

      const uploadResult: any =
        await this.uploadService.uploadImage(
          files.leftSidePhoto[0].buffer
        );

      leftSidePhotoUrl =
        uploadResult.secure_url;
    }

    if (files?.rightSidePhoto?.[0]) {

      const uploadResult: any =
        await this.uploadService.uploadImage(
          files.rightSidePhoto[0].buffer
        );

      rightSidePhotoUrl =
        uploadResult.secure_url;
    }

    if (files?.backPhoto?.[0]) {

      const uploadResult: any =
        await this.uploadService.uploadImage(
          files.backPhoto[0].buffer
        );

      backPhotoUrl =
        uploadResult.secure_url;
    }

    const progressPhoto =
      await this.service.create({
        assessmentId,
        notes,

        frontPhotoUrl,
        leftSidePhotoUrl,
        rightSidePhotoUrl,
        backPhotoUrl
      });

    return res.status(201).json({
      success: true,
      data: progressPhoto
    });
  };

  findByAssessment = async (
    req: Request<{ assessmentId: string }>,
    res: Response
  ) => {

    const progressPhoto =
      await this.service.findByAssessment(
        req.params.assessmentId
      );

    return res.status(200).json({
      success: true,
      data: progressPhoto
    });
  };

  update = async (
    req: Request<{ id: string }>,
    res: Response
  ) => {

    const progressPhoto =
      await this.service.update(
        req.params.id,
        req.body
      );

    return res.status(200).json({
      success: true,
      data: progressPhoto
    });
  };

  delete = async (
    req: Request<{ id: string }>,
    res: Response
  ) => {

    await this.service.delete(
      req.params.id
    );

    return res.status(204).send();
  };
}