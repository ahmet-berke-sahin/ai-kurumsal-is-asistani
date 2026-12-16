-- DropIndex
DROP INDEX "ai_model_prices_provider_model_effectiveFrom_key";

-- AlterTable
ALTER TABLE "ai_model_prices" ADD COLUMN     "companyId" TEXT;

-- AlterTable
ALTER TABLE "ai_usage_budgets" ADD COLUMN     "limitAlertSentAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "ai_usage_logs" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE INDEX "ai_model_prices_provider_model_effectiveFrom_idx" ON "ai_model_prices"("provider", "model", "effectiveFrom");

-- CreateIndex
CREATE UNIQUE INDEX "ai_model_prices_companyId_provider_model_effectiveFrom_key" ON "ai_model_prices"("companyId", "provider", "model", "effectiveFrom");

-- AddForeignKey
ALTER TABLE "ai_model_prices" ADD CONSTRAINT "ai_model_prices_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

