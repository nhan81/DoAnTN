CREATE TYPE "VipPaymentStatus" AS ENUM ('PENDING', 'PAID', 'FAILED');

ALTER TABLE "Problem"
ADD COLUMN "isVip" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "Problem_isVip_status_idx" ON "Problem"("isVip", "status");

CREATE TABLE "Company" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "logoUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Company_slug_key" ON "Company"("slug");

INSERT INTO "Company" ("id", "name", "slug", "updatedAt") VALUES
    ('00000000-0000-4000-8000-000000000001', 'Facebook', 'facebook', CURRENT_TIMESTAMP),
    ('00000000-0000-4000-8000-000000000002', 'Amazon', 'amazon', CURRENT_TIMESTAMP),
    ('00000000-0000-4000-8000-000000000003', 'Microsoft', 'microsoft', CURRENT_TIMESTAMP);

CREATE TABLE "ProblemCompany" (
    "problemId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    CONSTRAINT "ProblemCompany_pkey" PRIMARY KEY ("problemId", "companyId")
);

CREATE INDEX "ProblemCompany_companyId_problemId_idx" ON "ProblemCompany"("companyId", "problemId");

ALTER TABLE "ProblemCompany"
ADD CONSTRAINT "ProblemCompany_problemId_fkey"
FOREIGN KEY ("problemId") REFERENCES "Problem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProblemCompany"
ADD CONSTRAINT "ProblemCompany_companyId_fkey"
FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "VipMembership" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "VipMembership_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "VipMembership_userId_key" ON "VipMembership"("userId");

ALTER TABLE "VipMembership"
ADD CONSTRAINT "VipMembership_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "VipPayment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "txnRef" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" "VipPaymentStatus" NOT NULL DEFAULT 'PENDING',
    "vnpTransactionNo" TEXT,
    "responseCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "VipPayment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "VipPayment_txnRef_key" ON "VipPayment"("txnRef");
CREATE INDEX "VipPayment_userId_createdAt_idx" ON "VipPayment"("userId", "createdAt");

ALTER TABLE "VipPayment"
ADD CONSTRAINT "VipPayment_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
