"use client";

import { Button } from "@codegouvfr/react-dsfr/Button";
import { Input } from "@codegouvfr/react-dsfr/Input";
import { useActionState } from "react";

import { createCategorie } from "../../actions";

export const AddCategorieForm = ({
  commanditaireId,
  cohorteVaeCollectiveId,
}: {
  commanditaireId: string;
  cohorteVaeCollectiveId: string;
}) => {
  const [state, action, pending] = useActionState(createCategorie, {});

  return (
    <form action={action} className="flex items-start gap-6 mb-8">
      <Input
        data-testid="categorie-name-input"
        className="flex-1 mb-0"
        label="Catégorie"
        nativeInputProps={{ name: "nomCategorie", maxLength: 255 }}
        state={state.errors?.nomCategorie ? "error" : "default"}
        stateRelatedMessage={state.errors?.nomCategorie?.message}
      />
      <input type="hidden" name="commanditaireId" value={commanditaireId} />
      <input
        type="hidden"
        name="cohorteVaeCollectiveId"
        value={cohorteVaeCollectiveId}
      />
      <Button className="mt-8" iconId="fr-icon-add-line" disabled={pending}>
        Ajouter
      </Button>
    </form>
  );
};
