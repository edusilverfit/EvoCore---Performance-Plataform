import { Router } from "express";
import { GymController } from "../controllers/gym.controller";
import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";

const gymRoutes = Router();

gymRoutes.get("/public/:slug", GymController.getPublic);
gymRoutes.use(authMiddleware, authorize(["ADMIN"]));
gymRoutes.get("/me", GymController.getCurrent);
gymRoutes.patch("/me", GymController.updateCurrent);

export { gymRoutes };
