/*
  Warnings:

  - A unique constraint covering the columns `[qrCodeTokenHash]` on the table `students` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "students" ADD COLUMN     "qrCodeTokenHash" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "students_qrCodeTokenHash_key" ON "students"("qrCodeTokenHash");
