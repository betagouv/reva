-- AlterTable
ALTER TABLE "candidacy_candidate_info" ADD COLUMN     "residence_country_id" UUID;

-- AlterTable
ALTER TABLE "candidate" ADD COLUMN     "residence_country_id" UUID;

-- AddForeignKey
ALTER TABLE "candidacy_candidate_info" ADD CONSTRAINT "candidacy_candidate_info_residence_country_id_fkey" FOREIGN KEY ("residence_country_id") REFERENCES "country"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate" ADD CONSTRAINT "candidate_residence_country_id_fkey" FOREIGN KEY ("residence_country_id") REFERENCES "country"("id") ON DELETE SET NULL ON UPDATE CASCADE;
