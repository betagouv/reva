/*
  Warnings:

  - A unique constraint covering the columns `[certification_id,label,nom_etablissement]` on the table `parcours_certification` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "parcours_certification_certification_id_label_nom_etablisse_key" ON "parcours_certification"("certification_id", "label", "nom_etablissement");
