import { Request, Response } from "express";

import { AttendanceService } from "../services/AttendanceService";
import { AppError } from "../errors/AppError";

export class AttendanceController {
  private readonly attendanceService = new AttendanceService();

  checkIn = async (req: Request, res: Response) => {
    const { studentId } = req.body ?? {};

    if (typeof studentId !== "string" || !studentId.trim()) {
      throw new AppError("ID do aluno é obrigatório.", 400, "VALIDATION_ERROR");
    }

    const attendance =
      await this.attendanceService.checkIn(studentId);

    return res.status(201).json({
      success: true,
      data: attendance,
    });
  };

  history = async (
    req: Request<{ studentId: string }>,
    res: Response
  ) => {
    const attendance =
      await this.attendanceService.getHistory(req.params.studentId);

    return res.status(200).json({
      success: true,
      data: attendance,
    });
  };

  today = async (_req: Request, res: Response) => {
    const attendances =
      await this.attendanceService.getTodayAttendances();

    return res.status(200).json({
      success: true,
      data: attendances,
    });
  };

  todayCount = async (_req: Request, res: Response) => {
    const total =
      await this.attendanceService.getTodayCount();

    return res.status(200).json({
      success: true,
      data: {
        totalAttendances: total,
      },
    });
  };

  lastSevenDays = async (_req: Request, res: Response) => {
    const attendances =
      await this.attendanceService.getLastSevenDays();

    return res.status(200).json({
      success: true,
      data: attendances,
    });
  };

  qrCheckIn = async (req: Request, res: Response) => {
    const { token } = req.body ?? {};

    if (typeof token !== "string" || !token.trim()) {
      throw new AppError(
        "Token do QR Code é obrigatório.",
        400,
        "VALIDATION_ERROR"
      );
    }

    const result =
      await this.attendanceService.checkInWithQrCode(
        token.trim()
      );

    return res.status(201).json({
      success: true,
      message: "Entrada autorizada com sucesso.",
      data: result
    });
  };
}