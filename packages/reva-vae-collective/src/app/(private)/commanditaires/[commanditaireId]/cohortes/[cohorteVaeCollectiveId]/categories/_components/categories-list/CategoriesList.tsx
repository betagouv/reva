"use client";

import { Button } from "@codegouvfr/react-dsfr/Button";
import { createModal } from "@codegouvfr/react-dsfr/Modal";
import { useState } from "react";

import { deleteCategorie } from "../../actions";

type Categorie = { id: string; nom: string; candidacyCount: number };

const modal = createModal({
  id: "confirm-categorie-deletion",
  isOpenedByDefault: false,
});

export const CategoriesList = ({
  commanditaireId,
  cohorteVaeCollectiveId,
  categories,
}: {
  commanditaireId: string;
  cohorteVaeCollectiveId: string;
  categories: Categorie[];
}) => {
  const [categorieToDelete, setCategorieToDelete] = useState<Categorie | null>(
    null,
  );

  const deleteCategorieById = (categorieCohorteVaeCollectiveId: string) =>
    deleteCategorie({
      commanditaireVaeCollectiveId: commanditaireId,
      cohorteVaeCollectiveId,
      categorieCohorteVaeCollectiveId,
    });

  const handleDeleteButtonClick = async (categorie: Categorie) => {
    if (categorie.candidacyCount > 0) {
      setCategorieToDelete(categorie);
      modal.open();
      return;
    }
    await deleteCategorieById(categorie.id);
  };

  const handleConfirmButtonClick = async () => {
    if (categorieToDelete) {
      await deleteCategorieById(categorieToDelete.id);
    }
  };

  return (
    <>
      <modal.Component
        title={`Supprimer “${categorieToDelete?.nom ?? ""}”`}
        buttons={[
          {
            priority: "secondary",
            children: "Annuler",
          },
          {
            priority: "primary",
            onClick: handleConfirmButtonClick,
            children: "Supprimer",
          },
        ]}
      >
        <p>Des candidats ont déjà choisis cette catégorie.</p>
        <p>
          Il leur sera demandé de sélectionner une nouvelle catégorie à la
          prochaine ouverture de leur candidature depuis leur espace.
        </p>
        <p>Souhaitez-vous supprimer cette catégorie ?</p>
      </modal.Component>
      <ul className="fr-raw-list" data-testid="categories-list">
        {categories.map((categorie, index) => (
          <li key={categorie.id} className="flex items-center gap-6">
            <span
              className={`flex-1 min-w-0 break-words px-4 py-2 font-medium border-0 border-b border-solid border-[var(--border-default-grey)] ${index === 0 ? "border-t" : ""}`}
            >
              {categorie.nom}
            </span>
            <Button
              priority="tertiary no outline"
              iconId="fr-icon-delete-bin-line"
              title={`Supprimer ${categorie.nom}`}
              onClick={() => handleDeleteButtonClick(categorie)}
            />
          </li>
        ))}
      </ul>
    </>
  );
};
