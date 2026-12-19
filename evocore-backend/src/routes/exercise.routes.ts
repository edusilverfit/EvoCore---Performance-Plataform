import { Router } from "express";
import { ExerciseController } from "../controllers/ExerciseController";
import { ExercisePerformanceController } from "../controllers/ExercisePerformanceController";
import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";

const exerciseRoutes = Router();

const controller = new ExerciseController();
const performanceController = new ExercisePerformanceController();

exerciseRoutes.use(authMiddleware);

exerciseRoutes.post(
  "/",
  authorize(["ADMIN", "INSTRUCTOR"]),
  controller.create
);

exerciseRoutes.get(
  "/workout/:workoutId",
  authorize(["ADMIN", "INSTRUCTOR"]),
  controller.findByWorkout
);

exerciseRoutes.post(
  "/:id/performance",
  authorize(["ADMIN", "INSTRUCTOR", "STUDENT"]),
  performanceController.record
);
exerciseRoutes.get(
  "/:id/performance",
  authorize(["ADMIN", "INSTRUCTOR", "STUDENT"]),
  performanceController.list
);

exerciseRoutes.get(
  "/:id",
  authorize(["ADMIN", "INSTRUCTOR"]),
  controller.findById
);

exerciseRoutes.put(
  "/:id",
  authorize(["ADMIN", "INSTRUCTOR"]),
  controller.update
);

exerciseRoutes.delete(
  "/:id",
  authorize(["ADMIN", "INSTRUCTOR"]),
  controller.delete
);

export { exerciseRoutes };