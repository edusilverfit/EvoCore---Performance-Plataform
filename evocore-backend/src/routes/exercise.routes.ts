import { Router } from "express";
import { ExerciseController } from "../controllers/ExerciseController";
import { ExercisePerformanceController } from "../controllers/ExercisePerformanceController";
import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";

const exerciseRoutes = Router();

const controller = new ExerciseController();
const performanceController = new ExercisePerformanceController();

exerciseRoutes.use(authMiddleware, authorize(["ADMIN", "INSTRUCTOR"]));

exerciseRoutes.post(
  "/",
  controller.create
);

exerciseRoutes.get(
  "/workout/:workoutId",
  controller.findByWorkout
);

exerciseRoutes.post("/:id/performance", performanceController.record);
exerciseRoutes.get("/:id/performance", performanceController.list);

exerciseRoutes.get(
  "/:id",
  controller.findById
);

exerciseRoutes.put(
  "/:id",
  controller.update
);

exerciseRoutes.delete(
  "/:id",
  controller.delete
);

export { exerciseRoutes };