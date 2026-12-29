import { Button } from "@codegouvfr/react-dsfr/Button";

import { ResourcesBlock } from "../resources-block/ResourcesBlock";

export const SelectionPerimetreAccompagnement = ({
  backButtonUrl,
}: {
  backButtonUrl: string;
}) => (
  <div className="flex flex-col flex-1">
    <h1>Périmètre d’accompagnement via le Formacode</h1>

    <div className="flex gap-6 flex-col md:flex-row md:items-start mt-6">
      <div className="flex flex-col flex-1" />
      <ResourcesBlock />
    </div>

    <div className="mt-auto pt-12">
      <Button priority="secondary" linkProps={{ href: backButtonUrl }}>
        Retour
      </Button>
    </div>
  </div>
);
