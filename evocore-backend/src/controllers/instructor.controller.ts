import { Request, Response } from "express";

import { createInstructorService } from "../services/instructor/create-instructor.service";
import { deleteInstructorService } from "../services/instructor/delete-instructor.service";
import { getInstructorService } from "../services/instructor/get-instructors.service";
import { listInstructorsService } from "../services/instructor/list-instructors.service";
import { updateInstructorService } from "../services/instructor/update-instructor.service";
import {
  createInstructorSchema,
  updateInstructorSchema,
} from "../validators/instructor.validator";

export class InstructorController {
  static async create(req: Request, res: Response) {
    const data = createInstructorSchema.parse(req.body);
    const instructor = await createInstructorService(data, req.tenant?.gymId ?? null);

    return res.status(201).json({
      success: true,
      data: instructor,
    });
  }

  static async list(req: Request, res: Response) {
    const userId =
      req.user?.role === "INSTRUCTOR"
        ? req.user.id
        : undefined;
    const instructors = await listInstructorsService(userId, req.tenant?.gymId ?? null);

    return res.status(200).json({
      success: true,
      data: instructors,
    });
  }

  static async getById(req: Request<{ id: string }>, res: Response) {
    const instructor = await getInstructorService(req.params.id, req.tenant?.gymId ?? null);

    return res.status(200).json({
      success: true,
      data: instructor,
    });
  }

  static async update(req: Request<{ id: string }>, res: Response) {
    const data = updateInstructorSchema.parse(req.body);
    const instructor = await updateInstructorService({
      id: req.params.id,
      ...data,
    }, req.tenant?.gymId ?? null);

    return res.status(200).json({
      success: true,
      data: instructor,
    });
  }

  static async delete(req: Request<{ id: string }>, res: Response) {
    await deleteInstructorService(req.params.id, req.tenant?.gymId ?? null);

    return res.status(200).json({
      success: true,
      message: "Professor desativado com sucesso.",
    });
  }
}