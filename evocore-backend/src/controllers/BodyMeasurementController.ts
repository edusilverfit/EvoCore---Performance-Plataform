import { Request, Response } from "express";
import { BodyMeasurementService }
from "../services/BodyMeasurementService";

export class BodyMeasurementController {

  private readonly service =
    new BodyMeasurementService();

  create = async (
    req: Request,
    res: Response
  ) => {

    const result =
      await this.service.create(
        req.body
      );

    return res.status(201).json({
      success: true,
      data: result
    });
  };

  findByAssessment = async (
    req: Request<{ assessmentId: string }>,
    res: Response
  ) => {

    const measurement =
      await this.service.findByAssessment(
        req.params.assessmentId
      );

    return res.status(200).json({
      success: true,
      data: measurement
    });
  };

  update = async (
    req: Request<{ id: string }>,
    res: Response
  ) => {

    const measurement =
      await this.service.update(
        req.params.id,
        req.body
      );

    return res.status(200).json({
      success: true,
      data: measurement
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