import { Router } from "express";

import {
  InstructorRegistrationRequestController,
} from "../controllers/instructor-registration-request.controller";
import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";
import { publicRegistrationRateLimiter } from "../middlewares/rate-limit.middleware";

const instructorRegistrationRequestRoutes = Router();

instructorRegistrationRequestRoutes.post(
  "/",
  publicRegistrationRateLimiter,
  InstructorRegistrationRequestController.create
);

instructorRegistrationRequestRoutes.get(
  "/",
  authMiddleware,
  authorize(["ADMIN"]),
  InstructorRegistrationRequestController.list
);

instructorRegistrationRequestRoutes.patch(
  "/:id/approve",
  authMiddleware,
  authorize(["ADMIN"]),
  InstructorRegistrationRequestController.approve
);

instructorRegistrationRequestRoutes.patch(
  "/:id/resend-invitation",
  authMiddleware,
  authorize(["ADMIN"]),
  InstructorRegistrationRequestController.resendInvitation
);

instructorRegistrationRequestRoutes.patch(
  "/:id/reject",
  authMiddleware,
  authorize(["ADMIN"]),
  InstructorRegistrationRequestController.reject
);

instructorRegistrationRequestRoutes.patch(
  "/:id/correct-email",
  authMiddleware,
  authorize(["ADMIN"]),
  InstructorRegistrationRequestController.correctEmail
);

export { instructorRegistrationRequestRoutes };
