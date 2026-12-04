import { Request, Response } from "express";
import { AssessmentService } from "../services/AssessmentService";

export class AssessmentController {

  private readonly service =
    new AssessmentService();

  create = async (
    req: Request,
    res: Response
  ) => {
    const assessment =
      await this.service.create(req.body);

    return res.status(201).json({
      success: true,
      data: assessment,
    });
  };

  findByStudent = async (
    req: Request<{ studentId: string }>,
    res: Response
  ) => {
    const assessments =
      await this.service.findByStudent(req.params.studentId);

    return res.status(200).json({
      success: true,
      data: assessments,
    });
  };

  findById = async (
    req: Request<{ id: string }>,
    res: Response
  ) => {
    const assessment =
      await this.service.findById(req.params.id);

    return res.status(200).json({
      success: true,
      data: assessment,
    });
  };

  delete = async (
    req: Request<{ id: string }>,
    res: Response
  ) => {
    await this.service.delete(req.params.id);

    return res.status(204).send();
  };
}