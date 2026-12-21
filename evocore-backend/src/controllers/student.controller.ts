import { Request, Response } from "express";

import { createStudentService } from "../services/student/create-student.service";
import { listStudentsService } from "../services/student/list-students.service";
import { listInstructorStudentsService } from "../services/student/list-instructor-students.service";
import { getStudentService } from "../services/student/get-student.service";
import { updateStudentService } from "../services/student/update-student.service";
import { deleteStudentService } from "../services/student/delete-student.service";
import {
  createStudentSchema,
  updateStudentSchema,
} from "../validators/student.validator";
import { getAuthenticatedUserId } from "../utils/get-authenticated-user-id";
import { regenerateStudentQrService } from "../services/student/regenerate-student-qr.service";
import { getStudentPortalService } from "../services/student/get-student-portal.service";

export class StudentController {
  static async portal(req: Request, res: Response) {
    const data = await getStudentPortalService(getAuthenticatedUserId(req), req.tenant?.gymId ?? null);
    return res.status(200).json({ success: true, data });
  }

  static async create(req: Request, res: Response) {
    const data = createStudentSchema.parse(req.body);
    const student = await createStudentService(
      data,
      getAuthenticatedUserId(req),
      req.tenant?.gymId ?? null
    );

    return res.status(201).json({
      success: true,
      message: "Aluno criado com sucesso.",
      data: student,
    });
  }

  static async list(req: Request, res: Response) {
    const students =
      req.user?.role === "ADMIN"
        ? await listStudentsService(req.tenant?.gymId ?? null)
        : await listInstructorStudentsService(getAuthenticatedUserId(req), req.tenant?.gymId ?? null);

    return res.status(200).json({
      success: true,
      data: students,
    });
  }

  static async getById(req: Request<{ id: string }>, res: Response) {
    const student = await getStudentService(req.params.id, req.tenant?.gymId ?? null);

    return res.status(200).json({
      success: true,
      data: student,
    });
  }

  static async update(req: Request<{ id: string }>, res: Response) {
    const data = updateStudentSchema.parse(req.body);
    const student = await updateStudentService({
      id: req.params.id,
      actorId: getAuthenticatedUserId(req),
      gymId: req.tenant?.gymId ?? null,
      ...data,
    });

    return res.status(200).json({
      success: true,
      data: student,
    });
  }

  static async delete(req: Request<{ id: string }>, res: Response) {
    await deleteStudentService(req.params.id, req.tenant?.gymId ?? null);

    return res.status(200).json({
      success: true,
      message: "Aluno desativado com sucesso.",
    });
  }

  static async regenerateQrCode(req: Request<{ id: string }>, res: Response) {
    const result = await regenerateStudentQrService({
      studentId: req.params.id,
      actorId: getAuthenticatedUserId(req),
      gymId: req.tenant?.gymId ?? null,
    });

    return res.status(200).json({
      success: true,
      message: "QR Code regenerado com sucesso.",
      data: result,
    });
  }
}
