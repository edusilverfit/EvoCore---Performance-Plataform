import { Router } from "express";

import { BodyMeasurementController }
from "../controllers/BodyMeasurementController";

import { authMiddleware }
from "../middlewares/auth.middleware";
import { authorize }
from "../middlewares/authorize.middleware";

const measurementRoutes = Router();

const controller =
  new BodyMeasurementController();

measurementRoutes.use(authMiddleware, authorize(["ADMIN", "INSTRUCTOR"]));

measurementRoutes.post(
  "/",
  controller.create
);

measurementRoutes.get(
  "/assessment/:assessmentId",
  controller.findByAssessment
);

measurementRoutes.put(
  "/:id",
  controller.update
);

measurementRoutes.delete(
  "/:id",
  controller.delete
);

export { measurementRoutes };