/*
  Warnings:

  - Added the required column `updatedAt` to the `Sheet` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Sheet" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- CreateIndex
CREATE INDEX "Sheet_userId_idx" ON "Sheet"("userId");

-- CreateIndex
CREATE INDEX "Sheet_templateId_idx" ON "Sheet"("templateId");
