import { Router } from "express";
import { NotificationController } from "../controllers/NotificationController";
import { authMiddleware } from "../middlewares/auth.middleware";

const notificationRoutes = Router();
const controller = new NotificationController();

notificationRoutes.use(authMiddleware);
notificationRoutes.get("/", controller.list);
notificationRoutes.get("/unread-count", controller.unreadCount);
notificationRoutes.patch("/read-all", controller.markAllRead);
notificationRoutes.patch("/:id/read", controller.markRead);

export { notificationRoutes };
