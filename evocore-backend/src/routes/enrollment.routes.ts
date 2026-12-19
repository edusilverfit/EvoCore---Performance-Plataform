import { Router } from "express";

import { EnrollmentController } from "../controllers/enrollment.controller";

import { authMiddleware } from "../middlewares/auth.middleware";

import { authorize } from "../middlewares/authorize.middleware";

const enrollmentRoutes = Router();

enrollmentRoutes.post(
  "/me",
  authMiddleware,
  authorize(["STUDENT"]),
  EnrollmentController.createForStudent
);

enrollmentRoutes.post(
  "/",
  authMiddleware,
  authorize(["ADMIN"]),
  EnrollmentController.create
);

enrollmentRoutes.get(
  "/",
  authMiddleware,
  authorize(["ADMIN"]),
  EnrollmentController.list
);

enrollmentRoutes.patch(
  "/:id/cancel",
  authMiddleware,
  authorize(["ADMIN"]),
  EnrollmentController.cancel
);

export { enrollmentRoutes };