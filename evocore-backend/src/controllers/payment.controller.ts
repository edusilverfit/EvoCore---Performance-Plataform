import { Request, Response } from "express";

import { createPaymentSchema }
from "../validators/payment.validator";

import { createPaymentService }
from "../services/payment/create-payment.service";

import { listPaymentsService }
from "../services/payment/list-payments.service";

import { listPendingPaymentsService }
from "../services/payment/list-pending-payments.service";

import { payPaymentService }
from "../services/payment/pay-payment.service";

import { cancelPaymentService }
from "../services/payment/cancel-payment.service";

import { listOverduePaymentsService }
from "../services/payment/list-overdue-payment.service";
import { getAuthenticatedUserId } from "../utils/get-authenticated-user-id";
import { createMercadoPagoCheckoutService } from "../services/payment/create-mercado-pago-checkout.service";
import { processMercadoPagoOrderWebhook } from "../services/payment/process-mercado-pago-webhook.service";
import { validateMercadoPagoWebhookSignature } from "../services/payment/mercado-pago-webhook-signature";

export class PaymentController {
  static async createMercadoPagoCheckout(
    req: Request,
    res: Response
  ) {
    const id = Array.isArray(req.params.id)
      ? req.params.id[0]
      : req.params.id;

    const checkout = await createMercadoPagoCheckoutService(
      id,
      getAuthenticatedUserId(req),
      req.tenant?.gymId ?? null
    );

    return res.status(200).json({
      success: true,
      message: "Link de pagamento criado com sucesso.",
      data: checkout,
    });
  }

  static async mercadoPagoWebhook(
    req: Request,
    res: Response
  ) {
    const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET?.trim();

    if (!secret) {
      return res.status(503).json({
        success: false,
        code: "PAYMENT_WEBHOOK_NOT_CONFIGURED",
      });
    }

    const dataId = req.query["data.id"];
    const eventType =
      typeof req.body?.type === "string" ? req.body.type : "";
    const action =
      typeof req.body?.action === "string" ? req.body.action : undefined;

    const validSignature = validateMercadoPagoWebhookSignature({
      signature: req.headers["x-signature"],
      requestId: req.headers["x-request-id"],
      dataId,
      secret,
    });

    if (!validSignature || typeof dataId !== "string") {
      return res.status(401).json({
        success: false,
        code: "INVALID_PAYMENT_WEBHOOK_SIGNATURE",
      });
    }

    if (eventType !== "order") {
      return res.sendStatus(200);
    }

    const result = await processMercadoPagoOrderWebhook({
      resourceId: dataId,
      eventType,
      action,
    });

    if ("retryable" in result && result.retryable) {
      return res.status(503).json({
        success: false,
        code: "PAYMENT_WEBHOOK_NOT_YET_CORRELATED",
      });
    }

    return res.sendStatus(200);
  }

  static async create(
    req: Request,
    res: Response
  ) {
    const data =
      createPaymentSchema.parse(
        req.body
      );

    const payment =
      await createPaymentService(
        data,
        req.tenant?.gymId ?? null
      );

    return res.status(201).json({
      success: true,
      message:
        "Cobrança criada com sucesso.",
      data: payment,
    });
  }

  static async list(
    req: Request,
    res: Response
  ) {
    const payments =
      await listPaymentsService(req.tenant?.gymId ?? null);

    return res.status(200).json({
      success: true,
      data: payments,
    });
  }

  static async pending(
    req: Request,
    res: Response
  ) {
    const payments =
      await listPendingPaymentsService(req.tenant?.gymId ?? null);

    return res.status(200).json({
      success: true,
      data: payments,
    });
  }

  static async pay(
    req: Request,
    res: Response
  ) {
    const id = Array.isArray(req.params.id)
      ? req.params.id[0]
      : req.params.id;

    const payment =
      await payPaymentService(
        id,
        getAuthenticatedUserId(req),
        req.tenant?.gymId ?? null
      );

    return res.status(200).json({
      success: true,
      message:
        "Pagamento realizado com sucesso.",
      data: payment,
    });
  }

  static async cancel(
    req: Request,
    res: Response
  ) {
    const id = Array.isArray(req.params.id)
      ? req.params.id[0]
      : req.params.id;

    const payment =
      await cancelPaymentService(
        id,
        req.tenant?.gymId ?? null
      );

    return res.status(200).json({
      success: true,
      message:
        "Cobrança cancelada com sucesso.",
      data: payment,
    });
  }

  static async overdue(
    req: Request,
    res: Response
  ) {
    const payments =
      await listOverduePaymentsService(req.tenant?.gymId ?? null);

    return res.status(200).json({
      success: true,
      data: payments,
    });
  }
}