import { Router } from "express";

import { InstructorController } from "../controllers/instructor.controller";
import { authorize } from "../middlewares/authorize.middleware";
import { authMiddleware } from "../middlewares/auth.middleware";

const instructorRoutes = Router();

instructorRoutes.get(
  "/",
  authMiddleware,
  authorize(["ADMIN", "INSTRUCTOR"]),
  InstructorController.list
);

instructorRoutes.use(authMiddleware, authorize(["ADMIN"]));

instructorRoutes.post("/", InstructorController.create);
instructorRoutes.get("/:id", InstructorController.getById);
instructorRoutes.put("/:id", InstructorController.update);
instructorRoutes.delete("/:id", InstructorController.delete);

export { instructorRoutes };