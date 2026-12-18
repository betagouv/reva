import Tile from "@codegouvfr/react-dsfr/Tile";
import { useRouter } from "next/navigation";

import { useFeatureFlipping } from "@/components/feature-flipping/featureFlipping";

import { JuryUseCandidateForDashboard } from "../dashboard.hooks";

export const JuryResultTile = ({
  jury,
}: {
  jury: JuryUseCandidateForDashboard;
}) => {
  const router = useRouter();
  const { isFeatureActive } = useFeatureFlipping();
  const isAccompagnementV2Enabled = isFeatureActive("ACCOMPAGNEMENT_V2");

  if (!isAccompagnementV2Enabled) {
    return null;
  }

  const hasJuryResult = !!jury?.result;

  return (
    <Tile
      data-testid="jury-result-tile"
      disabled={!hasJuryResult}
      title="Résultat de passage devant le jury"
      orientation="horizontal"
      small
      imageSvg
      buttonProps={{
        onClick: () => {
          router.push("./jury-results");
        },
      }}
      imageUrl="/candidat/images/pictograms/student.svg"
      className="w-full"
    />
  );
};
