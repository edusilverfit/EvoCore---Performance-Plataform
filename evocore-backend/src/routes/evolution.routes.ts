import { Router } from "express";

import { EvolutionController }
from "../controllers/EvolutionController";

import { authMiddleware }
from "../middlewares/auth.middleware";
import { authorize }
from "../middlewares/authorize.middleware";

const evolutionRoutes =
  Router();

const controller =
  new EvolutionController();

evolutionRoutes.use(authMiddleware, authorize(["ADMIN", "INSTRUCTOR"]));

evolutionRoutes.get(
  "/student/:studentId",
  controller.getEvolution
);

evolutionRoutes.get(
  "/student/:studentId/summary",
  controller.getSummary
);

evolutionRoutes.get(
  "/student/:studentId/frequency",
  controller.getFrequency
);

evolutionRoutes.get(
  "/student/:studentId/dashboard",
  controller.getDashboard
);

export { evolutionRoutes };