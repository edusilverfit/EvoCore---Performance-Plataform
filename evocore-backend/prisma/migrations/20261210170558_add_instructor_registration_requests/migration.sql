-- CreateEnum
CREATE TYPE "InstructorRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "instructor_registration_requests" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "specialty" TEXT,
    "status" "InstructorRequestStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "instructor_registration_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "instructor_registration_requests_email_status_idx" ON "instructor_registration_requests"("email", "status");

-- CreateIndex
CREATE INDEX "instructor_registration_requests_status_createdAt_idx" ON "instructor_registration_requests"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "instructor_registration_requests" ADD CONSTRAINT "instructor_registration_requests_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
