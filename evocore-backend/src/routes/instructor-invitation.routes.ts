import { Router } from "express";
import { InstructorInvitationController } from "../controllers/instructor-invitation.controller";
import { invitationRateLimiter } from "../middlewares/rate-limit.middleware";

const instructorInvitationRoutes = Router();

instructorInvitationRoutes.post(
  "/accept",
  invitationRateLimiter,
  InstructorInvitationController.accept
);

export { instructorInvitationRoutes };
