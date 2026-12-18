import { Router } from "express";

import { StudentController } from "../controllers/student.controller";

import { authMiddleware } from "../middlewares/auth.middleware";

import { authorize } from "../middlewares/authorize.middleware";

const studentRoutes = Router();

studentRoutes.get(
  "/me/portal",
  authMiddleware,
  authorize(["STUDENT"]),
  StudentController.portal
);

studentRoutes.post(
  "/",
  authMiddleware,
  authorize(["ADMIN"]),
  StudentController.create
);


studentRoutes.get(
  "/",
  authMiddleware,
  authorize(["ADMIN", "INSTRUCTOR"]),
  StudentController.list
);

studentRoutes.post(
  "/:id/regenerate-qr",
  authMiddleware,
  authorize(["ADMIN"]),
  StudentController.regenerateQrCode
);

studentRoutes.get(
  "/:id",
  authMiddleware,
  authorize(["ADMIN"]),
  StudentController.getById
);

studentRoutes.put(
  "/:id",
  authMiddleware,
  authorize(["ADMIN"]),
  StudentController.update
);

studentRoutes.delete(
  "/:id",
  authMiddleware,
  authorize(["ADMIN"]),
  StudentController.delete
);

export { studentRoutes };