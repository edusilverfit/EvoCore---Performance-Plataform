import { Router } from "express";
import { WorkoutSessionController } from "../controllers/WorkoutSessionController";
import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";

const workoutSessionRoutes = Router();
const controller = new WorkoutSessionController();

workoutSessionRoutes.use(authMiddleware);
workoutSessionRoutes.post(
  "/workouts/:workoutId/sessions",
  authorize(["ADMIN", "INSTRUCTOR"]),
  controller.schedule
);
workoutSessionRoutes.get(
  "/workouts/:workoutId/sessions",
  authorize(["ADMIN", "INSTRUCTOR", "STUDENT"]),
  controller.list
);
workoutSessionRoutes.patch(
  "/workout-sessions/:sessionId/start",
  authorize(["ADMIN", "INSTRUCTOR", "STUDENT"]),
  controller.start
);
workoutSessionRoutes.patch(
  "/workout-sessions/:sessionId/complete",
  authorize(["ADMIN", "INSTRUCTOR", "STUDENT"]),
  controller.complete
);

export { workoutSessionRoutes };
