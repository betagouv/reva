import Badge from "@codegouvfr/react-dsfr/Badge";

import { useFeatureFlipping } from "@/components/feature-flipping/featureFlipping";
import { isCandidacyStatusEqualOrAbove } from "@/utils/isCandidacyStatusEqualOrAbove.util";

import { CandidacyUseCandidateForDashboard } from "../dashboard.hooks";
import { CertificationTile } from "../tiles/CertificationTile";
import { CertificationTileV2 } from "../tiles/CertificationTileV2";
import { DossierValidationTile } from "../tiles/DossierValidationTile";
import { ExperiencesTile } from "../tiles/ExperiencesTile";
import { FeasibilityTile } from "../tiles/FeasibilityTile";
import { FormationsTile } from "../tiles/FormationsTile";
import { GoalsTile } from "../tiles/GoalsTile";
import { JuryResultTile } from "../tiles/JuryResultTile";
import { OrganismTile } from "../tiles/OrganismTile";
import { SubmitCandidacyTile } from "../tiles/SubmitCandidacyTile";
import { TrainingTile } from "../tiles/TrainingTile";
import { TypeAccompagnementTile } from "../tiles/TypeAccompagnementTile";

import { DashboardTilesSection } from "./DashboardTilesSection";

export const DashboardAccompagneTilesGroup = ({
  candidacy,
  candidacyAlreadySubmitted,
  canSubmitCandidacy,
  hasSelectedOrganism,
  hasCompletedGoals,
  className,
}: {
  candidacy: CandidacyUseCandidateForDashboard;
  candidacyAlreadySubmitted: boolean;
  canSubmitCandidacy: boolean;
  hasSelectedOrganism: boolean;
  hasCompletedGoals: boolean;
  className?: string;
}) => {
  const isFeasibilityDemat = candidacy?.feasibilityFormat === "DEMATERIALIZED";
  const feasibility = candidacy?.feasibility;
  const endAccompagnementConfirmed =
    candidacy.endAccompagnementStatus === "CONFIRMED_BY_CANDIDATE" ||
    candidacy.endAccompagnementStatus === "CONFIRMED_BY_ADMIN";
  const isParcoursConfirme = isCandidacyStatusEqualOrAbove(
    candidacy.status,
    "PARCOURS_CONFIRME",
  );
  const { isFeatureActive } = useFeatureFlipping();
  const isAccompagnementV2Enabled = isFeatureActive("ACCOMPAGNEMENT_V2");
  const hasCompletedFormations =
    !!candidacy.candidate.highestDegree &&
    !!candidacy.candidate.niveauDeFormationLePlusEleve;

  return (
    <div
      className={`flex flex-col gap-y-8 ${className || ""}`}
      data-testid="dashboard-accompagne"
    >
      <CertificationTileV2 candidacy={candidacy} />
      <DashboardTilesSection
        title="Compléter ma candidature"
        icon="fr-icon-ball-pen-line"
      >
        <div
          className={`grid md:grid-cols-3 ${
            isAccompagnementV2Enabled ? "grid-rows-1" : "grid-rows-2"
          }`}
        >
          <CertificationTile
            selectedCertificationId={candidacy?.certification?.id}
            readOnly={isParcoursConfirme}
          />
          <TypeAccompagnementTile
            typeAccompagnement={candidacy.typeAccompagnement}
            disabled={isParcoursConfirme}
          />
          <GoalsTile
            hasCompletedGoals={hasCompletedGoals}
            readOnly={candidacyAlreadySubmitted}
          />
          {isAccompagnementV2Enabled && (
            <FormationsTile
              hasCompletedFormations={hasCompletedFormations}
              readOnly={candidacyAlreadySubmitted}
            />
          )}
          <ExperiencesTile
            experiences={candidacy.experiences}
            readOnly={candidacyAlreadySubmitted}
          />
          <OrganismTile
            hasSelectedCertification={!!candidacy.certification?.id}
            hasSelectedOrganism={hasSelectedOrganism}
            candidacyStatus={candidacy.status}
            endAccompagnementConfirmed={endAccompagnementConfirmed}
          />
          <SubmitCandidacyTile
            candidacyAlreadySubmitted={candidacyAlreadySubmitted}
            canSubmitCandidacy={canSubmitCandidacy}
          />
        </div>
      </DashboardTilesSection>

      <DashboardTilesSection
        title="Suivre mon parcours"
        icon="fr-icon-award-line"
        badge={
          !candidacyAlreadySubmitted ? (
            <Badge severity="warning">Candidature non envoyée</Badge>
          ) : undefined
        }
      >
        <div
          className={`grid grid-flow-row md:grid-flow-col grid-rows-1 ${
            isAccompagnementV2Enabled ? "md:grid-cols-2" : "md:grid-cols-3"
          }`}
        >
          <TrainingTile
            candidacyStatus={candidacy.status}
            firstAppointmentOccuredAt={candidacy.firstAppointmentOccuredAt}
          />
          <FeasibilityTile
            isFeasibilityDemat={isFeasibilityDemat}
            feasibility={feasibility}
          />
          <DossierValidationTile
            feasibility={candidacy.feasibility}
            activeDossierDeValidation={candidacy.activeDossierDeValidation}
            jury={candidacy.jury}
          />
        </div>
        <JuryResultTile jury={candidacy.jury} />
      </DashboardTilesSection>
    </div>
  );
};
