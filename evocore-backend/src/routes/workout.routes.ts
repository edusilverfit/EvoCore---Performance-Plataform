import { Router } from "express";

import { WorkoutController } from "../controllers/Workout.Controller";

import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";

const workoutRoutes = Router();

const controller =
  new WorkoutController();

workoutRoutes.use(authMiddleware, authorize(["ADMIN", "INSTRUCTOR"]));

workoutRoutes.post(
  "/",
  controller.create
);

workoutRoutes.get(
  "/",
  controller.findAll
);

workoutRoutes.get(
  "/:id",
  controller.findById
);

workoutRoutes.delete(
  "/:id",
  controller.delete
);

export { workoutRoutes };