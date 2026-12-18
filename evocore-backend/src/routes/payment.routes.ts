import { Router } from "express";

import { PaymentController }
from "../controllers/payment.controller";

import { authMiddleware }
from "../middlewares/auth.middleware";

import { authorize }
from "../middlewares/authorize.middleware";

const paymentRoutes = Router();

// Mercado Pago authenticates this endpoint through its signed webhook headers.
paymentRoutes.post(
  "/mercado-pago/webhook",
  PaymentController.mercadoPagoWebhook
);

paymentRoutes.post(
  "/:id/checkout",
  authMiddleware,
  authorize(["STUDENT"]),
  PaymentController.createMercadoPagoCheckout
);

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