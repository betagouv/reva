import { Button } from "@codegouvfr/react-dsfr/Button";
import { Card } from "@codegouvfr/react-dsfr/Card";

export const CategorisationCard = ({
  categorisationPageHref,
  hasCategories = false,
  className = "",
}: {
  categorisationPageHref: string;
  hasCategories?: boolean;
  className?: string;
}) => (
  <Card
    data-testid="categorisation-card"
    className={className}
    title={
      <span className="flex gap-2 items-center">
        <span className="fr-icon-filter-fill" />
        Système de catégorisation (optionnel)
        {hasCategories ? (
          <Button
            className="ml-auto"
            priority="secondary"
            linkProps={{ href: categorisationPageHref }}
          >
            Modifier
          </Button>
        ) : (
          <Button
            className="ml-auto text-white"
            linkProps={{ href: categorisationPageHref }}
          >
            Créer
          </Button>
        )}
      </span>
    }
    size="small"
    desc="Votre cohorte comprend plusieurs sous-groupes (société, filiale, autre) ? Ajoutez les ici ! Le candidat devra sélectionner une de ces catégories. Cela vous permet d’identifier plus facilement les candidats, en les filtrant par catégories."
  />
);
