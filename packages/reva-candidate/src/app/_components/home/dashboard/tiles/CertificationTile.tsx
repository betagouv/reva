import Tile from "@codegouvfr/react-dsfr/Tile";

import { useFeatureFlipping } from "@/components/feature-flipping/featureFlipping";

import { IncompleteBadge } from "./IncompleteBadge";

export const CertificationTile = ({
  selectedCertificationId,
  readOnly,
}: {
  selectedCertificationId?: string | null;
  readOnly?: boolean;
}) => {
  const { isFeatureActive } = useFeatureFlipping();
  const isAccompagnementV2Enabled = isFeatureActive("ACCOMPAGNEMENT_V2");

  if (isAccompagnementV2Enabled) {
    return null;
  }

  const hasCertification = !!selectedCertificationId;
  const href = hasCertification
    ? `./certification/${selectedCertificationId}`
    : "./search-certification";

  const getDesc = () => {
    if (!hasCertification) return undefined;
    return readOnly ? "Consulter" : "Modifier";
  };

  const commonProps = {
    "data-testid": "certification-tile",
    start: hasCertification ? undefined : <IncompleteBadge />,
    desc: getDesc(),
    title: "Diplôme visé",
    small: true as const,
    imageUrl: "/candidat/images/pictograms/search.svg",
  };

  return (
    <Tile
      {...commonProps}
      imageSvg
      linkProps={{ href }}
      className="h-[200px]"
    />
  );
};
