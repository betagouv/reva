import { CandidacyUseCandidateForDashboard } from "../dashboard.hooks";
import { CertificationTile } from "../tiles/CertificationTile";
import { CertificationTileV2 } from "../tiles/CertificationTileV2";
import { DossierValidationTile } from "../tiles/DossierValidationTile";
import { ExperiencesTile } from "../tiles/ExperiencesTile";
import { FeasibilityTile } from "../tiles/FeasibilityTile";
import { FormationsTile } from "../tiles/FormationsTile";
import { GoalsTile } from "../tiles/GoalsTile";
import { JuryResultTile } from "../tiles/JuryResultTile";
import { TypeAccompagnementTile } from "../tiles/TypeAccompagnementTile";

import { DashboardTilesSection } from "./DashboardTilesSection";

export const DashboardAutonomeTilesGroup = ({
  candidacy,
  className,
  hasCompletedGoals,
}: {
  candidacy: CandidacyUseCandidateForDashboard;
  className?: string;
  hasCompletedGoals: boolean;
}) => {
  const feasibility = candidacy?.feasibility;
  const hasFeasibilitySent = !!candidacy?.feasibility?.feasibilityFileSentAt;

  const isFeasibilityDemat = candidacy?.feasibilityFormat === "DEMATERIALIZED";

  const readOnly =
    feasibility?.decision === "PENDING" ||
    feasibility?.decision === "ADMISSIBLE" ||
    feasibility?.decision === "COMPLETE" ||
    feasibility?.decision === "REJECTED";

  const hasCompletedFormations =
    !!candidacy.candidate.highestDegree &&
    !!candidacy.candidate.niveauDeFormationLePlusEleve;

  return (
    <div
      className={`flex flex-col gap-y-8 ${className || ""}`}
      data-testid="dashboard-autonome"
    >
      <CertificationTileV2 candidacy={candidacy} />
      <DashboardTilesSection
        title="Compléter ma candidature"
        icon="fr-icon-ball-pen-line"
      >
        {isFeasibilityDemat ? (
          <>
            <div className="grid md:grid-cols-2 grid-rows-1">
              <CertificationTile
                selectedCertificationId={candidacy?.certification?.id}
                readOnly={hasFeasibilitySent}
              />
              <TypeAccompagnementTile
                typeAccompagnement={candidacy.typeAccompagnement}
                disabled={hasFeasibilitySent}
              />
            </div>
            <div className="grid md:grid-cols-3 grid-rows-1">
              <GoalsTile
                hasCompletedGoals={hasCompletedGoals}
                readOnly={readOnly}
              />
              <FormationsTile
                hasCompletedFormations={hasCompletedFormations}
                readOnly={readOnly}
              />
              <ExperiencesTile
                experiences={candidacy.experiences}
                readOnly={readOnly}
              />
            </div>
          </>
        ) : (
          <div className="grid md:grid-cols-2 grid-rows-1">
            <CertificationTile
              selectedCertificationId={candidacy?.certification?.id}
              readOnly={hasFeasibilitySent}
            />
            <TypeAccompagnementTile
              typeAccompagnement={candidacy.typeAccompagnement}
              disabled={hasFeasibilitySent}
            />
          </div>
        )}
      </DashboardTilesSection>

      <DashboardTilesSection
        title="Suivre mon parcours"
        icon="fr-icon-award-line"
      >
        <div className="grid grid-flow-row md:grid-flow-col md:grid-cols-2 grid-rows-1">
          <FeasibilityTile
            candidacyIsAutonome
            isFeasibilityDemat={isFeasibilityDemat}
            feasibility={feasibility}
            feasibilityFileDematAutonomeResourceHidden={
              candidacy.feasibilityFileDematAutonomeResourceHidden
            }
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
