import Card from "@codegouvfr/react-dsfr/Card";

import { CandidacyUseCandidateForDashboard } from "../dashboard.hooks";
import { DashboardVaeCollectiveTilesGroup } from "../persona-tiles-group/DashboardVaeCollectiveTilesGroup";

export const VaeCollectiveDashboard = ({
  candidacy,
  candidacyAlreadySubmitted,
  canSubmitCandidacy,
  hasSelectedOrganism,
  hasCompletedGoals,
}: {
  candidacy: CandidacyUseCandidateForDashboard;
  candidacyAlreadySubmitted: boolean;
  canSubmitCandidacy: boolean;
  hasSelectedOrganism: boolean;
  hasCompletedGoals: boolean;
}) => {
  return (
    <div className="flex flex-col gap-8">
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
      <DashboardVaeCollectiveTilesGroup
        candidacy={candidacy}
        candidacyAlreadySubmitted={candidacyAlreadySubmitted}
        canSubmitCandidacy={canSubmitCandidacy}
        hasSelectedOrganism={hasSelectedOrganism}
        hasCompletedGoals={hasCompletedGoals}
      />
    </div>
  );
};
