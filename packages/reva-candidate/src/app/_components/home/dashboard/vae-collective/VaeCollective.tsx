"use client";

import Select from "@codegouvfr/react-dsfr/Select";
import { useState } from "react";

import { CandidacyUseCandidateForDashboard } from "../dashboard.hooks";

import { VaeCollectiveCohorteCard } from "./VaeCollectiveCohorteCard";

export const VaeCollective = ({
  candidacy,
}: {
  candidacy: CandidacyUseCandidateForDashboard;
}) => {
  const categories = candidacy.cohorteVaeCollective?.categories ?? [];
  const [categorieId, setCategorieId] = useState(
    candidacy.categorieCohorteVaeCollective?.id ?? "",
  );

  return (
    <div className="flex flex-col gap-6">
      <VaeCollectiveCohorteCard candidacy={candidacy} />
      {categories.length > 0 && (
        <Select
          label="Choisissez l'option qui vous correspond :"
          hint="Vous avez un doute ? Vous pourrez modifier cette sélection à tout moment."
          nativeSelectProps={{
            value: categorieId,
            onChange: (event) => setCategorieId(event.target.value),
          }}
          data-testid="categorie-select"
        >
          <option value="" disabled hidden>
            Sélectionner une option
          </option>
          {categories.map((categorie) => (
            <option key={categorie.id} value={categorie.id}>
              {categorie.nom}
            </option>
          ))}
        </Select>
      )}
    </div>
  );
};
