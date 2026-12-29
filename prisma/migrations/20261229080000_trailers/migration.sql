-- CreateEnum
CREATE TYPE "TrailerStatus" AS ENUM ('AVAILABLE', 'MAINTENANCE', 'RETURNED');

-- AlterEnum
ALTER TYPE "ExpenseCategory" ADD VALUE 'TRAILER_RENT';

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN "altPhone" TEXT;

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN "rentPaymentId" TEXT;

-- AlterTable
ALTER TABLE "Job" ADD COLUMN "trailerId" TEXT;

-- CreateTable
CREATE TABLE "TrailerOwner" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "altPhone" TEXT,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrailerOwner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Trailer" (
    "id" TEXT NOT NULL,
    "plateNumber" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "trailerType" TEXT,
    "capacityTons" DOUBLE PRECISION,
    "monthlyRent" INTEGER NOT NULL,
    "rentFrom" TIMESTAMP(3),
    "status" "TrailerStatus" NOT NULL DEFAULT 'AVAILABLE',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Trailer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrailerRentPayment" (
    "id" TEXT NOT NULL,
    "trailerId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrailerRentPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Trailer_plateNumber_key" ON "Trailer"("plateNumber");

-- CreateIndex
CREATE INDEX "Trailer_ownerId_idx" ON "Trailer"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "TrailerRentPayment_trailerId_month_key" ON "TrailerRentPayment"("trailerId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "Expense_rentPaymentId_key" ON "Expense"("rentPaymentId");

-- CreateIndex
CREATE INDEX "Job_trailerId_idx" ON "Job"("trailerId");

-- AddForeignKey
ALTER TABLE "Job" ADD CONSTRAINT "Job_trailerId_fkey" FOREIGN KEY ("trailerId") REFERENCES "Trailer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_rentPaymentId_fkey" FOREIGN KEY ("rentPaymentId") REFERENCES "TrailerRentPayment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Trailer" ADD CONSTRAINT "Trailer_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "TrailerOwner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrailerRentPayment" ADD CONSTRAINT "TrailerRentPayment_trailerId_fkey" FOREIGN KEY ("trailerId") REFERENCES "Trailer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
