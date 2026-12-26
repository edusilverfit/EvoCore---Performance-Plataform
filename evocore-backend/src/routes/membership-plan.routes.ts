import { Router } from "express";
import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";
import { MembershipPlanController } from "../controllers/membership-plan.controller";

const membershipPlanRoutes = Router();

// Public listing is intentionally registered before the admin-only middleware.
// Tenant-specific plans are exposed only through each gym's public profile.
membershipPlanRoutes.get("/public", MembershipPlanController.listPublic);

membershipPlanRoutes.use(authMiddleware, authorize(["ADMIN"]));
membershipPlanRoutes.post("/", MembershipPlanController.create);
membershipPlanRoutes.get("/", MembershipPlanController.list);
membershipPlanRoutes.patch("/:id", MembershipPlanController.update);
membershipPlanRoutes.patch("/:id/status", MembershipPlanController.updateStatus);

export { membershipPlanRoutes };
