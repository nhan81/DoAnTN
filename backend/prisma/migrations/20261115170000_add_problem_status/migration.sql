CREATE TYPE "ProblemStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

ALTER TABLE "Problem"
ADD COLUMN "status" "ProblemStatus" NOT NULL DEFAULT 'PUBLISHED';

ALTER TABLE "Problem"
ALTER COLUMN "status" SET DEFAULT 'DRAFT';

CREATE INDEX "Problem_status_difficulty_idx" ON "Problem"("status", "difficulty");
