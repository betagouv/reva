-- AlterTable
ALTER TABLE "commanditaire_vae_collective" ADD COLUMN "anonymized_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "cohorte_vae_collective" ADD COLUMN "anonymized_at" TIMESTAMPTZ(6);
