import { Router } from "express";
import { AttendanceController } from "../controllers/Attendance.Controller";
import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";

const attendanceRoutes = Router();

const controller = new AttendanceController();

attendanceRoutes.use(authMiddleware, authorize(["ADMIN", "INSTRUCTOR"]));

attendanceRoutes.post(
  "/check-in",
  controller.checkIn
);

attendanceRoutes.get(
  "/student/:studentId",
  controller.history
);

attendanceRoutes.get(
  "/today",
  controller.today
);

attendanceRoutes.get(
  "/today/count",
  controller.todayCount
);

export { attendanceRoutes };