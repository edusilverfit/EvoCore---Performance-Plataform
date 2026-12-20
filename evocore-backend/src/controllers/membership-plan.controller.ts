import { Request, Response } from "express";
import { AppError } from "../errors/AppError";

import {
  createMembershipPlanSchema,
  updateMembershipPlanSchema,
  updateMembershipPlanStatusSchema,
} from "../validators/membership-plan.validator";
import { createMembershipPlanService } from "../services/membership-plan/create-membership-plan.service";
import { listMembershipPlansService } from "../services/membership-plan/list-membership-plan.service";
import { listPublicMembershipPlansService } from "../services/membership-plan/list-public-membership-plans.service";
import { updateMembershipPlanService } from "../services/membership-plan/update-membership-plan.service";

function getPlanId(req: Request): string {
  const id = req.params.id;

  if (typeof id !== "string" || id.length === 0) {
    throw new AppError("Identificador do plano inválido.", 400);
  }

  return id;
}

export class MembershipPlanController {
  static async create(req: Request, res: Response) {
    const data = createMembershipPlanSchema.parse(req.body);
    const plan = await createMembershipPlanService(data, req.tenant?.gymId ?? null);
    return res.status(201).json({ success: true, data: plan });
  }

  static async list(req: Request, res: Response) {
    const plans = await listMembershipPlansService(req.tenant?.gymId ?? null);
    return res.status(200).json({ success: true, data: plans });
  }

  static async listPublic(_req: Request, res: Response) {
    const plans = await listPublicMembershipPlansService();
    return res.status(200).json({ success: true, data: plans });
  }

  static async update(req: Request, res: Response) {
    const data = updateMembershipPlanSchema.parse(req.body);
    const plan = await updateMembershipPlanService(getPlanId(req), data, req.tenant?.gymId ?? null);
    return res.status(200).json({ success: true, data: plan });
  }

  static async updateStatus(req: Request, res: Response) {
    const { active } = updateMembershipPlanStatusSchema.parse(req.body);
    const plan = await updateMembershipPlanService(getPlanId(req), { active }, req.tenant?.gymId ?? null);
    return res.status(200).json({ success: true, data: plan });
  }
}
