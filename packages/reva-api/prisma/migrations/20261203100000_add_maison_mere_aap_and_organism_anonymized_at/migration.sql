-- AlterTable
ALTER TABLE "maison_mere_aap" ADD COLUMN "anonymized_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "organism" ADD COLUMN "anonymized_at" TIMESTAMPTZ(6);
