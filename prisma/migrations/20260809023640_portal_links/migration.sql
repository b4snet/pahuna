-- CreateEnum
CREATE TYPE "PortalLinkKind" AS ENUM ('PAYMENT', 'TABLE');

-- CreateEnum
CREATE TYPE "PortalLinkStatus" AS ENUM ('ACTIVE', 'USED', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PortalLinkAmount" AS ENUM ('DEPOSIT', 'REMAINING', 'TOTAL');

-- AlterTable
ALTER TABLE "business" ADD COLUMN     "publicEnabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "portal_link" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "kind" "PortalLinkKind" NOT NULL,
    "status" "PortalLinkStatus" NOT NULL DEFAULT 'ACTIVE',
    "token" TEXT NOT NULL,
    "label" TEXT,
    "amountType" "PortalLinkAmount",
    "amount" INTEGER,
    "bookingId" TEXT,
    "resourceId" TEXT,
    "expiresAt" TIMESTAMP(3),
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "portal_link_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "portal_link_token_key" ON "portal_link"("token");

-- CreateIndex
CREATE INDEX "portal_link_businessId_kind_status_idx" ON "portal_link"("businessId", "kind", "status");

-- CreateIndex
CREATE INDEX "portal_link_bookingId_idx" ON "portal_link"("bookingId");

-- CreateIndex
CREATE INDEX "portal_link_resourceId_idx" ON "portal_link"("resourceId");

-- AddForeignKey
ALTER TABLE "portal_link" ADD CONSTRAINT "portal_link_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_link" ADD CONSTRAINT "portal_link_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_link" ADD CONSTRAINT "portal_link_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "resource"("id") ON DELETE SET NULL ON UPDATE CASCADE;
