import Tile from "@codegouvfr/react-dsfr/Tile";
import { isBefore, parseISO } from "date-fns";
import { useRouter } from "next/navigation";

import { CandidacyStatusStep } from "@/graphql/generated/graphql";

export const TrainingTileV2 = ({
  candidacyStatus,
  firstAppointmentOccuredAt,
}: {
  candidacyStatus: CandidacyStatusStep;
  firstAppointmentOccuredAt?: string | null;
}) => {
  const router = useRouter();

  const shouldDisableTile =
    candidacyStatus == "PROJET" ||
    candidacyStatus == "VALIDATION" ||
    candidacyStatus == "PRISE_EN_CHARGE";

  return (
    <Tile
      data-testid="training-tile-v2"
      disabled={shouldDisableTile}
      title="Parcours et financement"
      orientation="horizontal"
      small
      imageSvg
      buttonProps={{
        onClick: () => {
          router.push(
            candidacyStatus == "PRISE_EN_CHARGE" &&
              !!firstAppointmentOccuredAt &&
              isBefore(parseISO(firstAppointmentOccuredAt), new Date())
              ? "./waiting-for-training"
              : "./validate-training",
          );
        },
      }}
      imageUrl="/candidat/images/pictograms/in-progress.svg"
      className="w-full"
    />
  );
};
