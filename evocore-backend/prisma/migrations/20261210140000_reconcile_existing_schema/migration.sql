-- AlterTable
ALTER TABLE "public"."exercises" ADD COLUMN     "executionNotes" TEXT,
ADD COLUMN     "exerciseOrder" INTEGER NOT NULL,
ADD COLUMN     "weight" DECIMAL(65,30);

-- CreateTable
CREATE TABLE "public"."Gym" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Gym_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."_GymToUser" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_GymToUser_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_GymToUser_B_index" ON "public"."_GymToUser"("B" ASC);

-- CreateIndex
CREATE INDEX "attendance_checkInAt_idx" ON "public"."attendance"("checkInAt" ASC);

-- CreateIndex
CREATE INDEX "attendance_studentId_idx" ON "public"."attendance"("studentId" ASC);

-- CreateIndex
CREATE INDEX "enrollments_planId_idx" ON "public"."enrollments"("planId" ASC);

-- CreateIndex
CREATE INDEX "enrollments_studentId_idx" ON "public"."enrollments"("studentId" ASC);

-- CreateIndex
CREATE INDEX "payments_status_idx" ON "public"."payments"("status" ASC);

-- CreateIndex
CREATE INDEX "payments_studentId_idx" ON "public"."payments"("studentId" ASC);

-- CreateIndex
CREATE INDEX "workouts_studentId_idx" ON "public"."workouts"("studentId" ASC);

-- AddForeignKey
ALTER TABLE "public"."_GymToUser" ADD CONSTRAINT "_GymToUser_A_fkey" FOREIGN KEY ("A") REFERENCES "public"."Gym"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."_GymToUser" ADD CONSTRAINT "_GymToUser_B_fkey" FOREIGN KEY ("B") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;