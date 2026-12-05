-- AlterTable
ALTER TABLE "billing_events" ALTER COLUMN "currency" SET DEFAULT 'AED';

-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "language" TEXT NOT NULL DEFAULT 'en';

-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "completionStatus" TEXT NOT NULL DEFAULT 'OFF_PLAN',
ADD COLUMN     "isSynthetic" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "qualification_profiles" ADD COLUMN     "budgetMax" DOUBLE PRECISION,
ADD COLUMN     "budgetMin" DOUBLE PRECISION,
ADD COLUMN     "currency" TEXT NOT NULL DEFAULT 'AED',
ADD COLUMN     "propertyPreference" TEXT;
