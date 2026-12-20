import { Request, Response } from "express";
import { AppError } from "../errors/AppError";
import { updateGymProfileSchema } from "../validators/gym-profile.validator";
import { getGymProfileService } from "../services/gym/get-gym-profile.service";
import { updateGymProfileService } from "../services/gym/update-gym-profile.service";
import { getPublicGymService } from "../services/gym/get-public-gym.service";

export class GymController {
  static async getPublic(req: Request, res: Response) {
    const slug = req.params.slug;
    if (typeof slug !== "string") {
      throw new AppError("Identificador público inválido.", 400, "INVALID_GYM_SLUG");
    }
    const gym = await getPublicGymService(slug);
    return res.status(200).json({ success: true, data: gym });
  }

  static async getCurrent(req: Request, res: Response) {
    const gym = await getGymProfileService(req.tenant?.gymId);
    return res.status(200).json({ success: true, data: gym });
  }

  static async updateCurrent(req: Request, res: Response) {
    const data = updateGymProfileSchema.parse(req.body);
    const gym = await updateGymProfileService(req.tenant?.gymId, data);
    return res.status(200).json({ success: true, data: gym });
  }
}
