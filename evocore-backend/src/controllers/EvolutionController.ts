import { Request, Response }
from "express";

import { EvolutionService }
from "../services/EvolutionService";

export class EvolutionController {

  private readonly service =
    new EvolutionService();

  getEvolution = async (
    req: Request<{ studentId: string }>,
    res: Response
  ) => {

    const result =
      await this.service.getEvolution(
        req.params.studentId
      );

    return res.json({
      success: true,
      data: result
    });
  };

  getSummary = async (
    req: Request<{ studentId: string }>,
    res: Response
  ) => {

    const result =
      await this.service.getSummary(
        req.params.studentId
      );

    return res.json({
      success: true,
      data: result
    });
  };

  getFrequency = async (
    req: Request<{ studentId: string }>,
    res: Response
  ) => {

    const result =
      await this.service.getFrequency(
        req.params.studentId
      );

    return res.json({
      success: true,
      data: result
    });
  };

  getDashboard = async (
    req: Request<{ studentId: string }>,
    res: Response
  ) => {

    const result =
      await this.service.getDashboard(
        req.params.studentId
      );

    return res.json({
      success: true,
      data: result
    });
  };
}