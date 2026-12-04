import { Router } from "express";
import { AssessmentController } from "../controllers/AssessmentController";
import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";

const assessmentRoutes = Router();

const controller =
  new AssessmentController();

assessmentRoutes.use(authMiddleware, authorize(["ADMIN", "INSTRUCTOR"]));

assessmentRoutes.post(
  "/",
  controller.create
);

assessmentRoutes.get(
  "/student/:studentId",
  controller.findByStudent
);

assessmentRoutes.get(
  "/:id",
  controller.findById
);

assessmentRoutes.delete(
  "/:id",
  controller.delete
);

export { assessmentRoutes };