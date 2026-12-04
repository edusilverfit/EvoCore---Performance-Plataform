import { Router } from "express";
import { AssessmentAppointmentController } from "../controllers/AssessmentAppointmentController";
import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";

const assessmentAppointmentRoutes = Router();
const controller = new AssessmentAppointmentController();

assessmentAppointmentRoutes.use(authMiddleware, authorize(["ADMIN"]));
assessmentAppointmentRoutes.get("/", controller.list);
assessmentAppointmentRoutes.post("/", controller.create);
assessmentAppointmentRoutes.patch("/:id/status", controller.updateStatus);

export { assessmentAppointmentRoutes };
