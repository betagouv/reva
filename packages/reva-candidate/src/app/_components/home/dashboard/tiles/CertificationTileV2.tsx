import Card from "@codegouvfr/react-dsfr/Card";

import { useFeatureFlipping } from "@/components/feature-flipping/featureFlipping";

import { CandidacyUseCandidateForDashboard } from "../dashboard.hooks";

export const CertificationTileV2 = ({
  candidacy,
}: {
  candidacy: CandidacyUseCandidateForDashboard;
}) => {
  const { isFeatureActive } = useFeatureFlipping();
  const isAccompagnementV2Enabled = isFeatureActive("ACCOMPAGNEMENT_V2");
  const certification = candidacy.certification;

  if (!isAccompagnementV2Enabled) {
    return null;
  }

  if (!certification) {
    return (
      <Card
        className="w-full mb-2"
        title="Diplôme visé"
        data-testid="certification-tile-v2"
        desc="Choisissez le diplôme que vous souhaitez obtenir"
        linkProps={{
          href: "./search-certification",
        }}
        enlargeLink
        endDetail={
          <span>Consulter ou modifier la certification sélectionnée</span>
        }
      />
    );
  }

  return (
    <Card
      className="w-full mb-2"
      title={certification.label}
      data-testid="certification-tile-v2"
      detail={<span>RNCP {certification.codeRncp}</span>}
      desc={certification.certificationAuthorityStructure?.label}
      linkProps={{
        href: `./certification/${certification.id}`,
      }}
      enlargeLink
      endDetail={
        <span>Consulter ou modifier la certification sélectionnée</span>
      }
    />
  );
};
