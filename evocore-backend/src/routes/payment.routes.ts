import { Router } from "express";

import { PaymentController }
from "../controllers/payment.controller";

import { authMiddleware }
from "../middlewares/auth.middleware";

import { authorize }
from "../middlewares/authorize.middleware";

const paymentRoutes = Router();

paymentRoutes.post(
  "/",
  authMiddleware,
  authorize(["ADMIN"]),
  PaymentController.create
);

paymentRoutes.get(
  "/",
  authMiddleware,
  authorize(["ADMIN"]),
  PaymentController.list
);

paymentRoutes.get(
  "/pending",
  authMiddleware,
  authorize(["ADMIN"]),
  PaymentController.pending
);

paymentRoutes.patch(
  "/:id/pay",
  authMiddleware,
  authorize(["ADMIN"]),
  PaymentController.pay
);

paymentRoutes.patch(
  "/:id/cancel",
  authMiddleware,
  authorize(["ADMIN"]),
  PaymentController.cancel
);

paymentRoutes.get(
  "/overdue",
  authMiddleware,
  authorize(["ADMIN"]),
  PaymentController.overdue
);

export { paymentRoutes };