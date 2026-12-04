import { Request, Response } from "express";
import { UploadService } from "../services/UploadService";
import { AppError } from "../errors/AppError";

export class UploadController {

  private readonly service =
    new UploadService();

  upload = async (
    req: Request,
    res: Response
  ) => {

    if (!req.file) {
      throw new AppError("Imagem obrigatória.", 400, "VALIDATION_ERROR");
    }

    const result: any =
      await this.service.uploadImage(
        req.file.buffer
      );

    return res.status(201).json({
      success: true,
      url: result.secure_url
    });
  };
}