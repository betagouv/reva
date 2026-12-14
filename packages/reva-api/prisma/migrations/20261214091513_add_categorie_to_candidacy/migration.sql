-- AlterTable
ALTER TABLE "candidacy" ADD COLUMN     "categorie_cohorte_vae_collective_id" UUID;

-- AddForeignKey
ALTER TABLE "candidacy" ADD CONSTRAINT "candidacy_categorie_cohorte_vae_collective_id_fkey" FOREIGN KEY ("categorie_cohorte_vae_collective_id") REFERENCES "categorie_cohorte_vae_collective"("id") ON DELETE SET NULL ON UPDATE CASCADE;
