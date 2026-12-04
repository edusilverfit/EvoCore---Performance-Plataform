import { Router } from "express";
import { UploadController } from "../controllers/UploadController";
import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";
import { upload } from "../middlewares/upload.middlewares";

const uploadRoutes = Router();

const controller =
  new UploadController();

uploadRoutes.post(
  "/",
  authMiddleware,
  authorize(["ADMIN", "INSTRUCTOR"]),
  upload.single("image"),
  controller.upload
);

export { uploadRoutes };