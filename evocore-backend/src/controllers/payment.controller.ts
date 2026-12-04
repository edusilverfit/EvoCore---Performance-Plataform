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

export class PaymentController {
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
        data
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
      await listPaymentsService();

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
      await listPendingPaymentsService();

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
        getAuthenticatedUserId(req)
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
        id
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
      await listOverduePaymentsService();

    return res.status(200).json({
      success: true,
      data: payments,
    });
  }
}