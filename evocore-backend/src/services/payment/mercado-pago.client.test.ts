import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  get: vi.fn(),
  isAxiosError: vi.fn(),
}));

vi.mock("axios", () => ({
  default: {
    post: mocks.post,
    get: mocks.get,
    isAxiosError: mocks.isAxiosError,
  },
}));

import {
  cancelMercadoPagoOrder,
  createMercadoPagoOrder,
  getMercadoPagoOrder,
} from "./mercado-pago.client";

describe("Mercado Pago Orders API client", () => {
  beforeEach(() => {
    vi.stubEnv("MERCADOPAGO_ACCESS_TOKEN", "TEST-ACCESS-TOKEN");
    vi.stubEnv("PUBLIC_APP_URL", "https://evocore.example.test");
    mocks.post.mockReset();
    mocks.get.mockReset();
    mocks.isAxiosError.mockReset().mockReturnValue(false);
  });

  it("creates Checkout Pro orders with server credentials and an idempotency key", async () => {
    mocks.post.mockResolvedValue({
      data: {
        id: "ORDER-123",
        type: "online",
        status: "created",
        external_reference: "payment-123",
        total_amount: "49.90",
        checkout_url: "https://www.mercadopago.com.br/checkout/v1/redirect",
      },
    });

    const order = await createMercadoPagoOrder({
      paymentId: "payment-123",
      amount: "49.90",
      description: "Plano mensal",
      payerEmail: "student@example.test",
      idempotencyKey: "attempt-uuid",
    });

    expect(order.id).toBe("ORDER-123");
    expect(mocks.post).toHaveBeenCalledWith(
      "https://api.mercadopago.com/v1/orders",
      expect.objectContaining({
        type: "online",
        processing_mode: "manual",
        capture_mode: "automatic_async",
        total_amount: "49.90",
        external_reference: "payment-123",
        payer: { email: "student@example.test" },
        config: {
          online: {
            success_url: "https://evocore.example.test/student-portal?payment=success",
            failure_url: "https://evocore.example.test/student-portal?payment=failure",
            pending_url: "https://evocore.example.test/student-portal?payment=pending",
            auto_return: "approved",
          },
        },
        items: [
          {
            title: "Plano mensal",
            unit_price: "49.90",
            quantity: 1,
          },
        ],
      }),
      expect.objectContaining({
        timeout: expect.any(Number),
        headers: {
          Authorization: "Bearer TEST-ACCESS-TOKEN",
          "Content-Type": "application/json",
          "X-Idempotency-Key": "attempt-uuid",
        },
      })
    );
  });

  it("rejects an order whose amount differs from the local invoice", async () => {
    mocks.post.mockResolvedValue({
      data: {
        id: "ORDER-123",
        type: "online",
        status: "created",
        external_reference: "payment-123",
        total_amount: "50.00",
        checkout_url: "https://www.mercadopago.com.br/checkout/v1/redirect",
      },
    });

    await expect(
      createMercadoPagoOrder({
        paymentId: "payment-123",
        amount: "49.90",
        description: "Plano mensal",
        payerEmail: "student@example.test",
        idempotencyKey: "attempt-uuid",
      })
    ).rejects.toMatchObject({
      statusCode: 502,
      code: "PAYMENT_PROVIDER_INVALID_RESPONSE",
    });
  });

  it("rejects an order linked to a different local payment", async () => {
    mocks.post.mockResolvedValue({
      data: {
        id: "ORDER-123",
        type: "online",
        status: "created",
        external_reference: "another-payment",
        total_amount: "49.90",
        checkout_url: "https://www.mercadopago.com.br/checkout/v1/redirect",
      },
    });

    await expect(
      createMercadoPagoOrder({
        paymentId: "payment-123",
        amount: "49.90",
        description: "Plano mensal",
        payerEmail: "student@example.test",
        idempotencyKey: "attempt-uuid",
      })
    ).rejects.toMatchObject({
      statusCode: 502,
      code: "PAYMENT_PROVIDER_INVALID_RESPONSE",
    });
  });

  it("rejects checkout URLs outside Mercado Pago HTTPS domains", async () => {
    mocks.post.mockResolvedValue({
      data: {
        id: "ORDER-123",
        type: "online",
        status: "created",
        total_amount: "49.90",
        checkout_url: "https://attacker.example/collect",
      },
    });

    await expect(
      createMercadoPagoOrder({
        paymentId: "payment-123",
        amount: "49.90",
        description: "Plano mensal",
        payerEmail: "student@example.test",
        idempotencyKey: "attempt-uuid",
      })
    ).rejects.toMatchObject({
      statusCode: 502,
      code: "PAYMENT_PROVIDER_INVALID_RESPONSE",
    });
  });

  it("requires an access token before calling Mercado Pago", async () => {
    vi.stubEnv("MERCADOPAGO_ACCESS_TOKEN", "");

    await expect(
      getMercadoPagoOrder("ORDER-123")
    ).rejects.toMatchObject({
      statusCode: 503,
      code: "PAYMENT_PROVIDER_NOT_CONFIGURED",
    });
    expect(mocks.get).not.toHaveBeenCalled();
  });

  it("cancels unpaid Checkout Pro orders with their own idempotency key", async () => {
    mocks.post.mockResolvedValue({
      data: {
        id: "ORDER-123",
        type: "online",
        status: "canceled",
        status_detail: "canceled",
      },
    });

    const order = await cancelMercadoPagoOrder(
      "ORDER-123",
      "attempt-uuid-cancel"
    );

    expect(order.status).toBe("canceled");
    expect(mocks.post).toHaveBeenCalledWith(
      "https://api.mercadopago.com/v1/orders/ORDER-123/cancel",
      {},
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer TEST-ACCESS-TOKEN",
          "X-Idempotency-Key": "attempt-uuid-cancel",
        }),
      })
    );
  });

  it("encodes the order identifier when retrieving the authoritative state", async () => {
    mocks.get.mockResolvedValue({
      data: {
        id: "ORDER / 123",
        type: "online",
        status: "processed",
        total_amount: "49.90",
      },
    });

    const order = await getMercadoPagoOrder("ORDER / 123");

    expect(order.status).toBe("processed");
    expect(mocks.get).toHaveBeenCalledWith(
      "https://api.mercadopago.com/v1/orders/ORDER%20%2F%20123",
      expect.objectContaining({
        headers: {
          Authorization: "Bearer TEST-ACCESS-TOKEN",
          Accept: "application/json",
        },
      })
    );
  });
});
