-- AlterTable
ALTER TABLE "Truck" ADD COLUMN     "trackerId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Truck_trackerId_key" ON "Truck"("trackerId");
