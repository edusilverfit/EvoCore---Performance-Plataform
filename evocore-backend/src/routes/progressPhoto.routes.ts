import { Router } from "express";
import { ProgressPhotoController }
from "../controllers/ProgressPhotoController";
import { authMiddleware }
from "../middlewares/auth.middleware";
import { authorize }
from "../middlewares/authorize.middleware";
import { upload } from "../middlewares/upload.middlewares";

const progressPhotoRoutes = Router();

const controller =
  new ProgressPhotoController();

progressPhotoRoutes.use(authMiddleware, authorize(["ADMIN", "INSTRUCTOR"]));

progressPhotoRoutes.post(
  "/upload",
  upload.fields([
    {
      name: "frontPhoto",
      maxCount: 1
    },
    {
      name: "leftSidePhoto",
      maxCount: 1
    },
    {
      name: "rightSidePhoto",
      maxCount: 1
    },
    {
      name: "backPhoto",
      maxCount: 1
    }
  ]),

  controller.create
);


progressPhotoRoutes.get(
  "/assessment/:assessmentId",
  controller.findByAssessment
);

progressPhotoRoutes.put(
  "/:id",
  controller.update
);

progressPhotoRoutes.delete(
  "/:id",
  controller.delete
);

export { progressPhotoRoutes };