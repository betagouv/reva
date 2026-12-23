import { CandidacyUseCandidateForDashboard } from "../dashboard.hooks";
import { DashboardVaeCollectiveTilesGroup } from "../persona-tiles-group/DashboardVaeCollectiveTilesGroup";
import { VaeCollectiveCohorteCard } from "../vae-collective/VaeCollectiveCohorteCard";

export const VaeCollectiveDashboard = ({
  candidacy,
  candidacyAlreadySubmitted,
  canSubmitCandidacy,
  hasSelectedOrganism,
  hasCompletedGoals,
  showCohorteCard = true,
}: {
  candidacy: CandidacyUseCandidateForDashboard;
  candidacyAlreadySubmitted: boolean;
  canSubmitCandidacy: boolean;
  hasSelectedOrganism: boolean;
  hasCompletedGoals: boolean;
  showCohorteCard?: boolean;
}) => {
  return (
    <div className="flex flex-col gap-8">
      {showCohorteCard && <VaeCollectiveCohorteCard candidacy={candidacy} />}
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
