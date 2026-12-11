import { Router } from "express";
import { InstructorInvitationController } from "../controllers/instructor-invitation.controller";

const instructorInvitationRoutes = Router();

instructorInvitationRoutes.post(
  "/accept",
  InstructorInvitationController.accept
);

export { instructorInvitationRoutes };