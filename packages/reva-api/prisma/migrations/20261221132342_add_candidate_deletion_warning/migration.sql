-- CreateEnum
CREATE TYPE "TimeBeforeCandidateDeletion" AS ENUM ('SIX_WEEKS', 'TWO_WEEKS', 'ONE_DAY');

-- CreateTable
CREATE TABLE "candidate_deletion_warning" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "candidate_id" UUID NOT NULL,
    "time_before_deletion" "TimeBeforeCandidateDeletion" NOT NULL,
    "sent_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "candidate_deletion_warning_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "candidate_deletion_warning_candidate_id_idx" ON "candidate_deletion_warning"("candidate_id");

-- AddForeignKey
ALTER TABLE "candidate_deletion_warning" ADD CONSTRAINT "candidate_deletion_warning_candidate_id_fkey" FOREIGN KEY ("candidate_id") REFERENCES "candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
