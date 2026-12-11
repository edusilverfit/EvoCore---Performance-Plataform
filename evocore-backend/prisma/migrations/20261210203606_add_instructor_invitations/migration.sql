-- CreateTable
CREATE TABLE "instructor_invitations" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "instructor_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "instructor_invitations_userId_key" ON "instructor_invitations"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "instructor_invitations_tokenHash_key" ON "instructor_invitations"("tokenHash");

-- CreateIndex
CREATE INDEX "instructor_invitations_expiresAt_idx" ON "instructor_invitations"("expiresAt");

-- AddForeignKey
ALTER TABLE "instructor_invitations" ADD CONSTRAINT "instructor_invitations_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
