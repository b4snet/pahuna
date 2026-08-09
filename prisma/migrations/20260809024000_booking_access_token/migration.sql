-- AlterTable
ALTER TABLE "booking" ADD COLUMN     "accessToken" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "booking_accessToken_key" ON "booking"("accessToken");

