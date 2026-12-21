import axios from "axios";
import { AppError } from "../../errors/AppError";

const MERCADO_PAGO_API_URL = "https://api.mercadopago.com";
const REQUEST_TIMEOUT_MS = 12_000;

export interface MercadoPagoOrderPayment {
  id?: string;
  amount?: string;
  paid_amount?: string;
  refunded_amount?: string;
  status?: string;
  status_detail?: string;
  payment_method?: {
    id?: string;
    type?: string;
  };
}

export interface MercadoPagoOrderRefund {
  id?: string;
  transaction_id?: string;
  reference_id?: string;
  amount?: string;
  status?: "processing" | "processed" | "failed" | string;
}

export interface MercadoPagoOrder {
  id: string;
  type: string;
  status: string;
  status_detail?: string;
  external_reference?: string;
  total_amount: string;
  total_paid_amount?: string;
  currency?: string;
  currency_id?: string;
  last_updated_date?: string;
  checkout_url?: string;
  transactions?: {
    payments?: MercadoPagoOrderPayment[];
    refunds?: MercadoPagoOrderRefund[];
  };
}

function amountToCents(value: string): number | null {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0
    ? Math.round(amount * 100)
    : null;
}

function getAccessToken() {
  const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();

  if (!accessToken) {
    throw new AppError(
      "O Mercado Pago ainda não está configurado.",
      503,
      "PAYMENT_PROVIDER_NOT_CONFIGURED"
    );
  }

  return accessToken;
}

function providerError(error: unknown): never {
  const status =
    axios.isAxiosError(error) ? error.response?.status : undefined;

  console.error("[mercado-pago] API request failed", {
    status: status ?? null,
    code: axios.isAxiosError(error) ? error.code ?? null : null,
  });

  throw new AppError(
    "Não foi possível comunicar com o Mercado Pago. Tente novamente.",
    502,
    "PAYMENT_PROVIDER_UNAVAILABLE"
  );
}

export async function createMercadoPagoOrder(input: {
  paymentId: string;
  amount: string;
  description: string;
  payerEmail: string;
  idempotencyKey: string;
}): Promise<MercadoPagoOrder> {
  const accessToken = getAccessToken();

  try {
    const response = await axios.post<MercadoPagoOrder>(
      `${MERCADO_PAGO_API_URL}/v1/orders`,
      {
        type: "online",
        processing_mode: "manual",
        capture_mode: "automatic_async",
        total_amount: input.amount,
        external_reference: input.paymentId,
        description: input.description.slice(0, 256),
        payer: {
          email: input.payerEmail,
        },
        config: {
          online: {
            success_url: `${getPublicAppUrl()}/student-portal?payment=success`,
            failure_url: `${getPublicAppUrl()}/student-portal?payment=failure`,
            pending_url: `${getPublicAppUrl()}/student-portal?payment=pending`,
            auto_return: "approved",
          },
        },
        items: [
          {
            title: input.description.slice(0, 256),
            quantity: 1,
            unit_price: input.amount,
          },
        ],
      },
      {
        timeout: REQUEST_TIMEOUT_MS,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          "X-Idempotency-Key": input.idempotencyKey,
        },
      }
    );

    const order = response.data;

    const requestedAmountCents = amountToCents(input.amount);
    const returnedAmountCents = amountToCents(order.total_amount);

    if (
      !order.id ||
      order.type !== "online" ||
      order.external_reference !== input.paymentId ||
      requestedAmountCents === null ||
      returnedAmountCents !== requestedAmountCents ||
      typeof order.checkout_url !== "string" ||
      !isTrustedCheckoutUrl(order.checkout_url)
    ) {
      console.error("[mercado-pago] Invalid checkout response", {
        hasOrderId: Boolean(order.id),
        hasCheckoutUrl: Boolean(order.checkout_url),
      });

      throw new AppError(
        "O Mercado Pago retornou uma URL de checkout inválida.",
        502,
        "PAYMENT_PROVIDER_INVALID_RESPONSE"
      );
    }

    return order;
  } catch (error) {
    if (error instanceof AppError) throw error;
    return providerError(error);
  }
}

export async function cancelMercadoPagoOrder(
  orderId: string,
  idempotencyKey: string
): Promise<MercadoPagoOrder> {
  const accessToken = getAccessToken();

  try {
    const response = await axios.post<MercadoPagoOrder>(
      `${MERCADO_PAGO_API_URL}/v1/orders/${encodeURIComponent(orderId)}/cancel`,
      {},
      {
        timeout: REQUEST_TIMEOUT_MS,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          "X-Idempotency-Key": idempotencyKey,
        },
      }
    );

    return response.data;
  } catch (error) {
    return providerError(error);
  }
}

export async function getMercadoPagoOrder(
  orderId: string
): Promise<MercadoPagoOrder> {
  const accessToken = getAccessToken();

  try {
    const response = await axios.get<MercadoPagoOrder>(
      `${MERCADO_PAGO_API_URL}/v1/orders/${encodeURIComponent(orderId)}`,
      {
        timeout: REQUEST_TIMEOUT_MS,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
        },
      }
    );

    return response.data;
  } catch (error) {
    return providerError(error);
  }
}

function getPublicAppUrl(): string {
  const configuredUrl = process.env.PUBLIC_APP_URL?.trim();
  const railwayDomain = process.env.RAILWAY_PUBLIC_DOMAIN?.trim();
  const fallbackUrl = railwayDomain
    ? `https://${railwayDomain.replace(/^https?:\/\//i, "")}`
    : "https://evocore.up.railway.app";

  try {
    const url = new URL(configuredUrl || fallbackUrl);
    if (url.protocol !== "https:") {
      throw new Error("PUBLIC_APP_URL must use HTTPS");
    }
    return url.origin;
  } catch {
    throw new AppError(
      "A URL pública do EvoCore não está configurada corretamente.",
      503,
      "PUBLIC_APP_URL_NOT_CONFIGURED"
    );
  }
}

function isTrustedCheckoutUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();

    return (
      url.protocol === "https:" &&
      (host === "mercadopago.com.br" ||
        host.endsWith(".mercadopago.com.br") ||
        host === "mercadopago.com" ||
        host.endsWith(".mercadopago.com"))
    );
  } catch {
    return false;
  }
}
