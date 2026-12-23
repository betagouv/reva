"use client";

import { Breadcrumb } from "@codegouvfr/react-dsfr/Breadcrumb";

import { useFeatureFlipping } from "@/components/feature-flipping/featureFlipping";
import { NameBadge } from "@/components/legacy/molecules/NameBadge/NameBadge";

import Dashboard from "../../../../_components/home/dashboard/Dashboard";

import { useCandidate } from "./candidate.hook";

export default function Home() {
  const { candidate, certification } = useCandidate();
  const { isFeatureActive } = useFeatureFlipping();
  const isAccompagnementV2Enabled = isFeatureActive("ACCOMPAGNEMENT_V2");

  const certificationLabel = certification
    ? `RNCP ${certification?.codeRncp} : ${certification?.label}`
    : "Certification non renseignée";

  return (
    <div data-testid="candidate-dashboard" className="flex-1 px-4 lg:px-6 pb-6">
      <Breadcrumb
        currentPageLabel={certificationLabel}
        className="mb-4"
        segments={[
          {
            label: "Mes candidatures",
            linkProps: {
              href: `../`,
            },
          },
        ]}
      />

      {isAccompagnementV2Enabled ? (
        <h1 className="text-dsfrGray-800 font-bold mb-0">
          {certificationLabel}
        </h1>
      ) : (
        <NameBadge
          as="h2"
          data-testid="project-home-fullname"
          firstname={candidate?.firstname}
          lastname={candidate?.lastname}
          givenName={candidate?.givenName || undefined}
        />
      )}
      <Dashboard />
    </div>
  );
}
