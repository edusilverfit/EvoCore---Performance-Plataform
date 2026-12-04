import { Request, Response } from "express";

import { financialDashboardService }
from "../services/dashboard/financial-dashboard.service";

export class DashboardController {
  static async financial(
    req: Request,
    res: Response
  ) {
    const dashboard =
      await financialDashboardService();

    return res.status(200).json({
      success: true,
      data: dashboard,
    });
  }
}