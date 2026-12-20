import { Request, Response } from "express";

import { ReportService }
from "../services/ReportService";

export class ReportController {

  private readonly service =
    new ReportService();

  generateStudentReport = async (
  req: Request,
  res: Response
) => {

  const studentId = Array.isArray(req.params.studentId)
    ? req.params.studentId[0]
    : req.params.studentId;

  const pdf =
    await this.service.generateStudentReport(
      studentId,
      req.tenant?.gymId ?? null
    );

  res.setHeader(
    "Content-Type",
    "application/pdf"
  );

  res.setHeader(
    "Content-Disposition",
    `attachment; filename=relatorio-${req.params.studentId}.pdf`
  );

  res.setHeader(
    "Content-Length",
    pdf.length
  );

  return res.end(pdf);
};
}