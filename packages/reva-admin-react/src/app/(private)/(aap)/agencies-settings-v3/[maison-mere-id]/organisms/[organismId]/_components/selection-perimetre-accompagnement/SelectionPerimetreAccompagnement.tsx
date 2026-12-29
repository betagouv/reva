import { Button } from "@codegouvfr/react-dsfr/Button";

export const SelectionPerimetreAccompagnement = ({
  backButtonUrl,
}: {
  backButtonUrl: string;
}) => (
  <div className="flex flex-col flex-1">
    <h1>Périmètre d’accompagnement via le Formacode</h1>

    <div className="mt-auto pt-12">
      <Button priority="secondary" linkProps={{ href: backButtonUrl }}>
        Retour
      </Button>
    </div>
  </div>
);
