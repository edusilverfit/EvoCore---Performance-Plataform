import { Router } from "express";
import { ExerciseController } from "../controllers/ExerciseController";
import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";

const exerciseRoutes = Router();

const controller =
  new ExerciseController();

exerciseRoutes.use(authMiddleware, authorize(["ADMIN", "INSTRUCTOR"]));

exerciseRoutes.post(
  "/",
  controller.create
);

exerciseRoutes.get(
  "/workout/:workoutId",
  controller.findByWorkout
);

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