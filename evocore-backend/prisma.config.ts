
import "dotenv/config";

import { defineConfig } from "prisma/config";
import process from "node:process";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL não está definida.");
}

let parsedUrl: URL;

try {
  parsedUrl = new URL(databaseUrl);
} catch {
  throw new Error("DATABASE_URL não contém uma URL válida.");
}

const expectedHost =
  "ep-delicate-recipe-bdwijjx7-pooler.c-8.us-east-2.aws.neon.tech";

const expectedDatabase = "neondb";

if (
  parsedUrl.hostname !== expectedHost ||
  parsedUrl.pathname.slice(1) !== expectedDatabase
) {
  throw new Error(
    "Operação Prisma bloqueada: banco não autorizado para integração.",
  );
}

export default defineConfig({
  schema: "./prisma/schema.prisma",
  datasource: {
    url: databaseUrl,
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
});
