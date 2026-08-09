-- AlterTable
ALTER TABLE "booking" ADD COLUMN     "eventTypeId" TEXT;

-- CreateTable
CREATE TABLE "event_type" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "capacity" INTEGER,
    "basePrice" INTEGER,
    "color" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_type_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "event_type_businessId_idx" ON "event_type"("businessId");

-- CreateIndex
CREATE INDEX "booking_businessId_eventTypeId_idx" ON "booking"("businessId", "eventTypeId");

-- AddForeignKey
ALTER TABLE "event_type" ADD CONSTRAINT "event_type_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking" ADD CONSTRAINT "booking_eventTypeId_fkey" FOREIGN KEY ("eventTypeId") REFERENCES "event_type"("id") ON DELETE SET NULL ON UPDATE CASCADE;
