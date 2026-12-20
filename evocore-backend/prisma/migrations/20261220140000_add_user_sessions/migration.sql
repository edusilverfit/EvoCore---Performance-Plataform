-- Persist authenticated sessions so individual tokens can be revoked.
CREATE TABLE "user_sessions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3),

    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "user_sessions_userId_revokedAt_expiresAt_idx"
    ON "user_sessions"("userId", "revokedAt", "expiresAt");

CREATE INDEX "user_sessions_expiresAt_idx"
    ON "user_sessions"("expiresAt");

ALTER TABLE "user_sessions"
    ADD CONSTRAINT "user_sessions_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
