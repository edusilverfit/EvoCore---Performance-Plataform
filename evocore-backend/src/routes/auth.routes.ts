import { Router } from "express";
import { AuthController } from "../controllers/auth.controller";
import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";

const authRoutes = Router();
const controller = new AuthController();

authRoutes.post(
  "/register",
  authMiddleware,
  authorize(["ADMIN"]),
  controller.register
);

authRoutes.post(
  "/login",
  controller.login
);

export { authRoutes };
