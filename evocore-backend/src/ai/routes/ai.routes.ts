import { Router } from "express";
import { AiController } from "../ai.controller";
import { authMiddleware } from "../../middlewares/auth.middleware";
import { authorize } from "../../middlewares/authorize.middleware";

const aiRoutes = Router();
const controller = new AiController();

aiRoutes.use(authMiddleware, authorize(["ADMIN", "INSTRUCTOR"]));
aiRoutes.post("/chat", controller.chat);
aiRoutes.get("/tools", controller.listTools);
aiRoutes.post("/tools/:toolName", controller.executeTool);

export { aiRoutes };
