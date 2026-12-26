import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const expectedIntegrationHost =
  "ep-delicate-recipe-bdwijjx7-pooler.c-8.us-east-2.aws.neon.tech";

const expectedIntegrationDatabase = "neondb";

const isTestEnvironment = process.env.NODE_ENV === "test";

if (isTestEnvironment) {
  const testUrl = process.env.TEST_DATABASE_URL;

  if (!testUrl) {
    throw new Error(
      "TEST_DATABASE_URL não está definida. Inicialização do Prisma bloqueada.",
    );
  }

  let testHost: string;

  try {
    testHost = new URL(testUrl).hostname;
  } catch {
    throw new Error("TEST_DATABASE_URL não contém uma URL válida.");
  }

  const testDatabase = new URL(testUrl).pathname.slice(1);

  if (
    testHost !== expectedIntegrationHost ||
    testDatabase !== expectedIntegrationDatabase
  ) {
    throw new Error("Banco de testes não autorizado.");
  }

  process.env.DATABASE_URL = testUrl;
}

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL não está definida.");
}

const adapter = new PrismaPg({ connectionString });

export const prisma = new PrismaClient({ adapter });
