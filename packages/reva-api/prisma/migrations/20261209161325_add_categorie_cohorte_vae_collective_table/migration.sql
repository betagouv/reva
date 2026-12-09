-- CreateTable
CREATE TABLE "categorie_cohorte_vae_collective" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "nom" VARCHAR(255) NOT NULL,
    "cohorte_vae_collective_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6),

    CONSTRAINT "categorie_cohorte_vae_collective_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "categorie_cohorte_vae_collective" ADD CONSTRAINT "categorie_cohorte_vae_collective_cohorte_vae_collective_id_fkey" FOREIGN KEY ("cohorte_vae_collective_id") REFERENCES "cohorte_vae_collective"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
