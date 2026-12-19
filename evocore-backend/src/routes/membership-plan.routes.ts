import { Router } from "express";
import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";
import { MembershipPlanController } from "../controllers/membership-plan.controller";

const membershipPlanRoutes = Router();

// Public catalog: only active plans and no administrative mutation data.
membershipPlanRoutes.get("/public", MembershipPlanController.listPublic);

membershipPlanRoutes.use(authMiddleware, authorize(["ADMIN"]));
membershipPlanRoutes.post("/", MembershipPlanController.create);
membershipPlanRoutes.get("/", MembershipPlanController.list);
membershipPlanRoutes.patch("/:id", MembershipPlanController.update);
membershipPlanRoutes.patch("/:id/status", MembershipPlanController.updateStatus);

export { membershipPlanRoutes };
