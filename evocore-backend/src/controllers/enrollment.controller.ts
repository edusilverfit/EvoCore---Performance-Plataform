import { Request, Response } from "express";

import { createEnrollmentSchema } from "../validators/enrollment.validator";

import { createEnrollmentService } from "../services/enrollment/create.enrollment.service";

import { listEnrollmentsService } from "../services/enrollment/list-enrollment.service";

import { cancelEnrollmentService } from "../services/enrollment/cancel-enrollment.service";

export class EnrollmentController {
  static async create(
    req: Request,
    res: Response
  ) {
    const data =
      createEnrollmentSchema.parse(
        req.body
      );

    const enrollment =
      await createEnrollmentService(
        data
      );

    return res.status(201).json({
      success: true,
      message:
        "Matrícula criada com sucesso.",
      data: enrollment,
    });
  }

  static async list(
    req: Request,
    res: Response
  ) {
    const enrollments =
      await listEnrollmentsService();

    return res.status(200).json({
      success: true,
      data: enrollments,
    });
  }

  static async cancel(
    req: Request,
    res: Response
  ) {
    const id = Array.isArray(req.params.id)
      ? req.params.id[0]
      : req.params.id;

    const enrollment =
      await cancelEnrollmentService(
        id
      );

    return res.status(200).json({
      success: true,
      message:
        "Matrícula cancelada com sucesso.",
      data: enrollment,
    });
  }
}