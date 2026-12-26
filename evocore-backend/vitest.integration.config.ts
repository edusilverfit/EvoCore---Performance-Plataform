import { defineConfig } from "vitest/config";

const integrationUrl = process.env.TEST_DATABASE_URL;

if (!integrationUrl) {
  throw new Error(
    "TEST_DATABASE_URL não está definida. Testes de integração bloqueados.",
  );
}

let integrationHost: string;

try {
  integrationHost = new URL(integrationUrl).hostname;
} catch {
  throw new Error("TEST_DATABASE_URL não contém uma URL válida.");
}

const expectedHost =
  "ep-delicate-recipe-bdwijjx7-pooler.c-8.us-east-2.aws.neon.tech";
const expectedDatabase = "neondb";

const integrationDatabase = new URL(integrationUrl).pathname.slice(1);

if (
  integrationHost !== expectedHost ||
  integrationDatabase !== expectedDatabase
) {
  throw new Error("Banco de integração não autorizado.");
}

// A suíte utilizará exclusivamente a URL validada.
process.env.DATABASE_URL = integrationUrl;
process.env.NODE_ENV = "test";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.integration.test.ts"],
    clearMocks: true,
    restoreMocks: true,
    testTimeout: 20_000,
    hookTimeout: 30_000,
    fileParallelism: false,
  },
});
