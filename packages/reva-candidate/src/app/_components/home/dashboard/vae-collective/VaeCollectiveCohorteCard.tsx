import Card from "@codegouvfr/react-dsfr/Card";

import { CandidacyUseCandidateForDashboard } from "../dashboard.hooks";

export const VaeCollectiveCohorteCard = ({
  candidacy,
}: {
  candidacy: CandidacyUseCandidateForDashboard;
}) => (
  <Card
    size="small"
    classes={{ title: "text-xs text-dsfrGray-500", content: "pb-0" }}
    title={
      <span>
        <span className="fr-icon--sm fr-icon-building-fill mr-2" />
        {
          candidacy.cohorteVaeCollective?.commanditaireVaeCollective
            ?.raisonSociale
        }
      </span>
    }
    desc={
      <div className="text-dsfrGray-titleGrey text-xl font-bold">
        {candidacy.cohorteVaeCollective?.nom}
      </div>
    }
  />
);
