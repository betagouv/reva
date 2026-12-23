import { Tabs } from "@codegouvfr/react-dsfr/Tabs";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";

import { useFeatureFlipping } from "@/components/feature-flipping/featureFlipping";
import { candidateCanSubmitCandidacyToAap } from "@/utils/candidateCanSubmitCandidacyToAap.util";

import { Accompagnement } from "./accompagnement/Accompagnement";
import { DashboardBanner } from "./banners/DashboardBanner";
import { DashboardSidebar } from "./dashboard-sidebar/DashboardSidebar";
import { useCandidacyForDashboard } from "./dashboard.hooks";
import { NonVaeCollectiveDashboard } from "./personas-dashboard/NonVaeCollectiveDashboard";
import { VaeCollectiveDashboard } from "./personas-dashboard/VaeCollectiveDashboard";
import { VaeCollective } from "./vae-collective/VaeCollective";

const Dashboard = () => {
  const { isFeatureActive } = useFeatureFlipping();
  const isCandidateDropOutV2Enabled = isFeatureActive("CANDIDATE_DROP_OUT_V2");
  const isAccompagnementV2Enabled = isFeatureActive("ACCOMPAGNEMENT_V2");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");

  const { candidacy, candidacyAlreadySubmitted, archiveCandidacy } =
    useCandidacyForDashboard();

  const hasSelectedCertification = useMemo(
    () => candidacy?.certification?.id !== undefined,
    [candidacy],
  );

  const hasCompletedGoals = useMemo(
    () => (candidacy?.goals && candidacy.goals.length > 0) || false,
    [candidacy],
  );

  const hasCompletedExperience = useMemo(
    () => (candidacy?.experiences && candidacy.experiences.length > 0) || false,
    [candidacy],
  );

  const hasSelectedOrganism = useMemo(
    () => candidacy?.organism?.id !== undefined,
    [candidacy],
  );

  const hasFeasibilitySent = useMemo(
    () => !!candidacy?.feasibility?.feasibilityFileSentAt,
    [candidacy],
  );

  const canSubmitCandidacy = useMemo(
    () =>
      candidateCanSubmitCandidacyToAap({
        hasSelectedCertification,
        hasCompletedGoals,
        hasSelectedOrganism,
        hasCompletedExperience,
        candidacyAlreadySubmitted,
      }),
    [
      hasSelectedCertification,
      hasCompletedGoals,
      hasSelectedOrganism,
      hasCompletedExperience,
      candidacyAlreadySubmitted,
    ],
  );

  if (!candidacy) {
    return null;
  }

  const candidacyIsAutonome = candidacy.typeAccompagnement === "AUTONOME";
  const candidacyIsAccompagne = candidacy.typeAccompagnement === "ACCOMPAGNE";
  const candidacyIsVaeCollective = !!candidacy.cohorteVaeCollective;
  const selectedTabId =
    tabParam === "accompagnement"
      ? "accompagnement"
      : tabParam === "vae-collective" && candidacyIsVaeCollective
        ? "vae-collective"
        : "defaut";

  const handleCandidacyDropOut = () => {
    archiveCandidacy.mutateAsync();
  };

  const candidacyDashboard = candidacyIsVaeCollective ? (
    <VaeCollectiveDashboard
      candidacy={candidacy}
      candidacyAlreadySubmitted={candidacyAlreadySubmitted}
      canSubmitCandidacy={canSubmitCandidacy}
      hasSelectedOrganism={hasSelectedOrganism}
      hasCompletedGoals={hasCompletedGoals}
      showCohorteCard={!isAccompagnementV2Enabled}
    />
  ) : (
    <NonVaeCollectiveDashboard
      candidacy={candidacy}
      candidacyAlreadySubmitted={candidacyAlreadySubmitted}
      canSubmitCandidacy={canSubmitCandidacy}
      hasSelectedOrganism={hasSelectedOrganism}
      hasCompletedGoals={hasCompletedGoals}
      candidacyIsAutonome={candidacyIsAutonome}
      candidacyIsAccompagne={candidacyIsAccompagne}
      isCandidateDropOutV2Enabled={isCandidateDropOutV2Enabled}
      handleCandidacyDropOut={handleCandidacyDropOut}
      hasFeasibilitySent={hasFeasibilitySent}
    />
  );

  return (
    <div>
      {!isAccompagnementV2Enabled && candidacy.certification && (
        <p className="text-xl">
          RNCP {candidacy.certification.codeRncp} :{" "}
          {candidacy.certification.label}
        </p>
      )}
      <DashboardBanner
        candidacy={candidacy}
        canSubmitCandidacy={canSubmitCandidacy}
        candidacyAlreadySubmitted={candidacyAlreadySubmitted}
      />
      <div className="flex flex-col-reverse lg:flex-row gap-8 mt-12">
        <div className="basis-2/3 flex flex-col gap-8">
          {isAccompagnementV2Enabled ? (
            <Tabs
              selectedTabId={selectedTabId}
              onTabChange={(tabId) => {
                const params = new URLSearchParams(searchParams.toString());
                params.set("tab", tabId);
                router.push(`${pathname}?${params.toString()}`);
              }}
              tabs={[
                {
                  tabId: "defaut",
                  label: "Candidature",
                  iconId: "fr-icon-draft-fill",
                },
                {
                  tabId: "accompagnement",
                  label: "Accompagnement",
                  iconId: "fr-icon-group-fill",
                },
                ...(candidacyIsVaeCollective
                  ? [
                      {
                        tabId: "vae-collective",
                        label: "VAE collective",
                        iconId: "fr-icon-suitcase-2-fill" as const,
                      },
                    ]
                  : []),
              ]}
            >
              {selectedTabId === "accompagnement" ? (
                <Accompagnement
                  candidacy={candidacy}
                  candidacyAlreadySubmitted={candidacyAlreadySubmitted}
                  canSubmitCandidacy={canSubmitCandidacy}
                />
              ) : selectedTabId === "vae-collective" ? (
                <VaeCollective candidacy={candidacy} />
              ) : (
                candidacyDashboard
              )}
            </Tabs>
          ) : (
            candidacyDashboard
          )}
        </div>
        <DashboardSidebar
          candidacy={candidacy}
          className="basis-1/3"
          hideAccompagnementCard={
            !isAccompagnementV2Enabled || selectedTabId === "accompagnement"
          }
        />
      </div>
    </div>
  );
};

export default Dashboard;
