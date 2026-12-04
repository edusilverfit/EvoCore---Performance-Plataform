import { Request, Response } from "express";

import {
  createMembershipPlanSchema,
} from "../validators/membership-plan.validator";

import {
  createMembershipPlanService,
} from "../services/membership-plan/create-membership-plan.service";

import {
  listMembershipPlansService,
} from "../services/membership-plan/list-membership-plan.service";

export class MembershipPlanController {
  static async create(
    req: Request,
    res: Response
  ) {
    const data =
      createMembershipPlanSchema.parse(
        req.body
      );

    const plan =
      await createMembershipPlanService(
        data
      );

    return res.status(201).json({
      success: true,
      data: plan,
    });
  }

  static async list(
    req: Request,
    res: Response
  ) {
    const plans =
      await listMembershipPlansService();

    return res.status(200).json({
      success: true,
      data: plans,
    });
  }
}