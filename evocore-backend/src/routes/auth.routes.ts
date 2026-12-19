import { Router } from "express";
import { AuthController } from "../controllers/auth.controller";
import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";
import {
  adminAccountRateLimiter,
  loginRateLimiter,
  publicRegistrationRateLimiter,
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
  "/register-student",
  publicRegistrationRateLimiter,
  controller.registerStudent
);

authRoutes.post(
  "/login",
  loginRateLimiter,
  controller.login
);

authRoutes.get("/gyms", authMiddleware, controller.listGyms);

export { authRoutes };
