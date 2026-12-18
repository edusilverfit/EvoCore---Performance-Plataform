import { Router } from "express";
import { AuthController } from "../controllers/auth.controller";
import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";
import {
  adminAccountRateLimiter,
  loginRateLimiter,
} from "../middlewares/rate-limit.middleware";

const authRoutes = Router();
const controller = new AuthController();

authRoutes.post(
  "/register",
  authMiddleware,
  authorize(["ADMIN"]),
  adminAccountRateLimiter,
  controller.register
);

authRoutes.post(
  "/login",
  loginRateLimiter,
  controller.login
);

export { authRoutes };
