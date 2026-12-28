-- CreateTable
CREATE TABLE "organism_on_formacode_and_degree" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "organism_id" UUID NOT NULL,
    "formacode_id" UUID NOT NULL,
    "degree_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6),

    CONSTRAINT "organism_on_formacode_and_degree_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organism_on_formacode_and_degree_organism_id_formacode_id_d_key" ON "organism_on_formacode_and_degree"("organism_id", "formacode_id", "degree_id");

-- AddForeignKey
ALTER TABLE "organism_on_formacode_and_degree" ADD CONSTRAINT "organism_on_formacode_and_degree_organism_id_fkey" FOREIGN KEY ("organism_id") REFERENCES "organism"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organism_on_formacode_and_degree" ADD CONSTRAINT "organism_on_formacode_and_degree_formacode_id_fkey" FOREIGN KEY ("formacode_id") REFERENCES "formacode"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organism_on_formacode_and_degree" ADD CONSTRAINT "organism_on_formacode_and_degree_degree_id_fkey" FOREIGN KEY ("degree_id") REFERENCES "degree"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
