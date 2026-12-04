import { Router } from "express";

import { ReportController }
from "../controllers/ReportController";

import { authMiddleware }
from "../middlewares/auth.middleware";
import { authorize }
from "../middlewares/authorize.middleware";

const reportRoutes =
  Router();

const controller =
  new ReportController();

reportRoutes.get(
  "/student/:studentId",
  authMiddleware,
  authorize(["ADMIN"]),
  controller.generateStudentReport
);

export {
  reportRoutes
};