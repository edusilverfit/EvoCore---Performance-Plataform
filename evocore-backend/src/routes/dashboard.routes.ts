import { Router } from "express";

import { DashboardController }
from "../controllers/dashboard.controller";

import { authMiddleware }
from "../middlewares/auth.middleware";

import { authorize }
from "../middlewares/authorize.middleware";

const dashboardRoutes = Router();

dashboardRoutes.get(
  "/financial",
  authMiddleware,
  authorize(["ADMIN"]),
  DashboardController.financial
);

export { dashboardRoutes };