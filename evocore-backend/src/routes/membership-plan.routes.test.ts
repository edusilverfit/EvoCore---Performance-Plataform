import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const controllerMocks = vi.hoisted(() => ({
  create: vi.fn(),
  list: vi.fn(),
  listPublic: vi.fn(),
  update: vi.fn(),
  updateStatus: vi.fn(),
}));

vi.mock("../controllers/membership-plan.controller", () => ({
  MembershipPlanController: {
    create: controllerMocks.create,
    list: controllerMocks.list,
    listPublic: controllerMocks.listPublic,
    update: controllerMocks.update,
    updateStatus: controllerMocks.updateStatus,
  },
}));

import { membershipPlanRoutes } from "./membership-plan.routes";
import { errorMiddleware } from "../middlewares/error.middleware";
import { requestIdMiddleware } from "../middlewares/request-id.middleware";

let server: Server;
let baseUrl: string;

beforeEach(async () => {
  vi.clearAllMocks();

  controllerMocks.listPublic.mockImplementation((_req, res) =>
    res.status(200).json({
      success: true,
      data: [{ id: "public-plan", name: "Plano público" }],
    })
  );

  const app = express();
  app.use(requestIdMiddleware);
  app.use(express.json());
  app.use("/api/plans", membershipPlanRoutes);
  app.use(errorMiddleware);

  server = await new Promise<Server>((resolve) => {
    const listeningServer = app.listen(0, () => resolve(listeningServer));
  });

  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterEach(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

describe("membership plan routes", () => {
  it("allows unauthenticated users to read the public plan catalog", async () => {
    const response = await fetch(`${baseUrl}/api/plans/public`);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      success: true,
      data: [{ id: "public-plan" }],
    });
    expect(controllerMocks.listPublic).toHaveBeenCalledOnce();
  });

  it("keeps the administrative plan listing behind authentication", async () => {
    const response = await fetch(`${baseUrl}/api/plans/`);

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({
      success: false,
      code: "AUTHENTICATION_REQUIRED",
    });
    expect(controllerMocks.list).not.toHaveBeenCalled();
  });
});
