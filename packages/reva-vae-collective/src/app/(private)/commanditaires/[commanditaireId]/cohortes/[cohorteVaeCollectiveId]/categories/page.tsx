import { Button } from "@codegouvfr/react-dsfr/Button";

import { RoleDependentBreadcrumb } from "@/components/role-dependent-breadcrumb/RoleDependentBreadcrumb";

import { AddCategorieForm } from "./_components/add-categorie-form/AddCategorieForm";
import { CategoriesList } from "./_components/categories-list/CategoriesList";
import { getCohorteById } from "./actions";

export default async function CategoriesPage({
  params,
}: {
  params: Promise<{ commanditaireId: string; cohorteVaeCollectiveId: string }>;
}) {
  const { commanditaireId, cohorteVaeCollectiveId } = await params;

  const cohorte = await getCohorteById(commanditaireId, cohorteVaeCollectiveId);

  if (!cohorte) {
    throw new Error("Cohorte non trouvée");
  }

  const cohortePageHref = `/commanditaires/${commanditaireId}/cohortes/${cohorteVaeCollectiveId}`;

  return (
    <div className="flex flex-col w-full">
      <RoleDependentBreadcrumb
        className="mt-0 mb-4"
        currentPageLabel="Système de catégorisation"
        segments={[
          {
            label: "Cohortes",
            linkProps: {
              href: `/commanditaires/${commanditaireId}/cohortes`,
            },
          },
          {
            label: cohorte.nom,
            linkProps: {
              href: cohortePageHref,
            },
          },
        ]}
      />
      <h1>Système de catégorisation</h1>
      <p className="text-xl mb-12">
        Votre cohorte comprend plusieurs sous-groupes (société, filiale, autre)
        ? Ajoutez les ici ! Le candidat devra sélectionner une de ces
        catégories. Cela vous permet d’identifier plus facilement les candidats,
        en les filtrant par catégories.
      </p>
      <AddCategorieForm
        commanditaireId={commanditaireId}
        cohorteVaeCollectiveId={cohorteVaeCollectiveId}
      />
      {cohorte.categories.length ? (
        <CategoriesList
          commanditaireId={commanditaireId}
          cohorteVaeCollectiveId={cohorteVaeCollectiveId}
          categories={cohorte.categories}
        />
      ) : (
        <p data-testid="no-categories-message">
          Aucune catégorie ajoutée. Le système de catégorisation est désactivé,
          ajoutez au moins une catégorie pour l’activer.
        </p>
      )}
      <Button
        className="mt-6"
        priority="secondary"
        linkProps={{ href: cohortePageHref }}
      >
        Retour
      </Button>
    </div>
  );
}
