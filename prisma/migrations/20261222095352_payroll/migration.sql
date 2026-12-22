-- AlterEnum
ALTER TYPE "ExpenseCategory" ADD VALUE 'SALARIES';

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "payrollEntryId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Expense_payrollEntryId_key" ON "Expense"("payrollEntryId");

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_payrollEntryId_fkey" FOREIGN KEY ("payrollEntryId") REFERENCES "PayrollEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;
