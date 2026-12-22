import assert from "node:assert/strict";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import express from "express";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gymRoutes } from "../src/routes/gym.routes.ts";
import { updateGymProfileService } from "../src/services/gym/update-gym-profile.service.ts";
import { prisma as appPrisma } from "../src/lib/prisma.ts";
import { demonstrateWorkout } from "./workout-demo.mjs";
import { demonstrateAttendanceAndAssessments } from "./attendance-assessment-demo.mjs";
import { demonstrateStudentPortal } from "./portal-demo.mjs";

const url = new URL(process.env.DATABASE_URL ?? "postgresql://invalid");
if (url.hostname !== "127.0.0.1" || url.pathname !== "/evocore_demo") {
  throw new Error("Use exclusivamente o banco local temporário de demonstração.");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.toString() }) });
let server;
let vite;
let browser;
try {
  const gym = await prisma.gym.create({ data: { name: "Academia de demonstração", slug: "academia-demo" } });
  const emptyGym = await prisma.gym.create({
    data: { name: "Academia em preparação", slug: "academia-em-preparacao", city: "Barretos", state: "SP" },
  });
  const plan = await prisma.membershipPlan.create({
    data: { name: "Plano de demonstração", price: 120, durationMonths: 1, gymId: gym.id },
  });
  const secondPlan = await prisma.membershipPlan.create({
    data: { name: "Plano trimestral", price: 300, durationMonths: 3, gymId: gym.id },
  });
  const app = express();
  app.use("/api/gyms", gymRoutes);
  if (process.env.EVOCORE_BROWSER_DEMO === "1") {
    const frontend = fileURLToPath(new URL("../../evocore-front/", import.meta.url));
    const requireFrontend = createRequire(new URL("../../evocore-front/package.json", import.meta.url));
    const { createServer } = await import(pathToFileURL(requireFrontend.resolve("vite")).href);
    process.env.VITE_API_URL = "";
    vite = await createServer({ root: frontend, server: { middlewareMode: true }, appType: "spa" });
    app.use(vite.middlewares);
    const { chromium } = requireFrontend("@playwright/test");
    browser = await chromium.launch({ headless: true });
  }
  server = await new Promise((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/gyms/public/academia-demo`);
  assert.equal(response.status, 200);
  const profile = (await response.json()).data;
  assert.equal(profile.name, gym.name);
  assert.equal(profile.membershipPlans[0].id, plan.id);
  assert.equal(Number(profile.membershipPlans[0].price), 120);
  assert.deepEqual(profile.membershipPlans.map((item) => item.id), [plan.id, secondPlan.id]);
  await updateGymProfileService(gym.id, { description: "Aulas e treinos personalizados", city: "Barretos" });
  const updatedProfileResponse = await fetch(`http://127.0.0.1:${server.address().port}/api/gyms/public/academia-demo`);
  assert.equal(updatedProfileResponse.status, 200);
  const updatedProfile = (await updatedProfileResponse.json()).data;
  assert.equal(updatedProfile.description, "Aulas e treinos personalizados");
  assert.equal(updatedProfile.city, "Barretos");
  if (browser) {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/academia/academia-demo`);
    await page.getByRole("heading", { name: gym.name }).first().waitFor();
    await page.getByText("Aulas e treinos personalizados").waitFor();
    await page.getByRole("heading", { name: plan.name }).waitFor();
    await page.getByLabel("Duração do plano").selectOption("3");
    await page.getByRole("heading", { name: secondPlan.name }).waitFor();
    assert.equal(await page.getByRole("heading", { name: plan.name }).count(), 0);
    await page.getByLabel("Duração do plano").selectOption("all");
    await page.getByRole("article").filter({ hasText: plan.name }).getByRole("link", { name: "Criar conta de aluno" }).click();
    assert.equal(new URL(page.url()).searchParams.get("planId"), plan.id);
    await page.close();
    const mobile = await browser.newPage({ viewport: { width: 375, height: 812 }, isMobile: true });
    await mobile.goto(`http://127.0.0.1:${server.address().port}/academia/academia-demo`);
    await mobile.getByRole("heading", { name: plan.name }).waitFor();
    const dimensions = await mobile.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }));
    assert.ok(dimensions.content <= dimensions.viewport, "A página deve caber na largura móvel.");
    await mobile.goto(`http://127.0.0.1:${server.address().port}/academia/${emptyGym.slug}`);
    await mobile.getByRole("heading", { name: emptyGym.name }).first().waitFor();
    await mobile.getByRole("heading", { name: "Novos planos em breve" }).waitFor();
    await mobile.close();
    console.log("Página pública e navegação para cadastro validadas no navegador.");
    console.log("Página móvel e estado sem planos validados.");
  }
  const updated = await prisma.membershipPlan.update({
    where: { id: plan.id },
    data: { price: 135, active: false },
  });
  const stored = await prisma.membershipPlan.findUniqueOrThrow({ where: { id: plan.id } });
  assert.equal(Number(updated.price), 135);
  assert.equal(Number(stored.price), 135);
  assert.equal(stored.active, false);
  const refreshed = await fetch(`http://127.0.0.1:${server.address().port}/api/gyms/public/academia-demo`);
  assert.equal(refreshed.status, 200);
  const refreshedProfile = (await refreshed.json()).data;
  assert.deepEqual(refreshedProfile.membershipPlans.map((item) => item.id), [secondPlan.id]);
  const workoutFixture = await demonstrateWorkout(prisma, gym);
  await demonstrateAttendanceAndAssessments(prisma, gym, secondPlan, workoutFixture);
  await demonstrateStudentPortal(workoutFixture);
  console.log("Catálogo e consulta pública pela API validados no PostgreSQL temporário.");
} finally {
  if (browser) await browser.close();
  if (vite) await vite.close();
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  await prisma.$disconnect();
  await appPrisma.$disconnect();
}
