-- Phase A: add explicit user-to-gym memberships without changing legacy access paths.
-- Existing Gym.users implicit relation is intentionally retained during the transition.
CREATE TYPE "MembershipStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'REVOKED');

ALTER TABLE "gyms"
  ADD COLUMN "slug" TEXT,
  ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE UNIQUE INDEX "gyms_slug_key" ON "gyms"("slug");

CREATE TABLE "gym_memberships" (
  "id" TEXT NOT NULL,
  "gymId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "role" "Role" NOT NULL,
  "status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gym_memberships_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "gym_memberships_gymId_userId_key"
  ON "gym_memberships"("gymId", "userId");
CREATE INDEX "gym_memberships_userId_status_idx"
  ON "gym_memberships"("userId", "status");
CREATE INDEX "gym_memberships_gymId_role_status_idx"
  ON "gym_memberships"("gymId", "role", "status");

ALTER TABLE "gym_memberships"
  ADD CONSTRAINT "gym_memberships_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "gyms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "gym_memberships"
  ADD CONSTRAINT "gym_memberships_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
