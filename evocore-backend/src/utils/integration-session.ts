import { randomUUID } from "node:crypto";

import { prisma } from "../lib/prisma";

const sessionIds = new Map<string, string>();

export async function createPersistedIntegrationSession(userId: string) {
  const id = randomUUID();
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  await prisma.userSession.create({
    data: { id, userId, expiresAt },
  });

  sessionIds.set(userId, id);
  return id;
}

export function getPersistedIntegrationSessionId(userId: string) {
  const id = sessionIds.get(userId);
  if (!id) {
    throw new Error(`No persisted integration session registered for user ${userId}`);
  }
  return id;
}
