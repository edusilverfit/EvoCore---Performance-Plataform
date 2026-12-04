import { Router } from "express";

import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";

import { MembershipPlanController } from "../controllers/membership-plan.controller";

const membershipPlanRoutes =
  Router();

membershipPlanRoutes.post(
  "/",
  authMiddleware,
  authorize(["ADMIN"]),
  MembershipPlanController.create
);

membershipPlanRoutes.get(
  "/",
  authMiddleware,
  authorize(["ADMIN"]),
  MembershipPlanController.list
);

export {
  membershipPlanRoutes,
};