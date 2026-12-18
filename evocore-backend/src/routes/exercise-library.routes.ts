import { Router } from "express";
import { ExerciseLibraryController } from "../controllers/ExerciseLibraryController";
import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";

const exerciseLibraryRoutes = Router();
const controller = new ExerciseLibraryController();

exerciseLibraryRoutes.use(authMiddleware, authorize(["ADMIN", "INSTRUCTOR"]));
exerciseLibraryRoutes.get("/", controller.list);
exerciseLibraryRoutes.post("/", controller.create);
exerciseLibraryRoutes.put("/:id", controller.update);
exerciseLibraryRoutes.delete("/:id", controller.deactivate);

export { exerciseLibraryRoutes };
