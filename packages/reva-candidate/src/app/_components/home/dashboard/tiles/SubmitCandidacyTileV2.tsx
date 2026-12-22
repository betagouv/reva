import Tile from "@codegouvfr/react-dsfr/Tile";
import { useRouter } from "next/navigation";

export const SubmitCandidacyTileV2 = ({
  candidacyAlreadySubmitted,
  canSubmitCandidacy,
}: {
  candidacyAlreadySubmitted: boolean;
  canSubmitCandidacy: boolean;
}) => {
  const router = useRouter();

  return (
    <Tile
      data-testid="submit-candidacy-tile-v2"
      disabled={!candidacyAlreadySubmitted && !canSubmitCandidacy}
      title="Vérification et envoi de la candidature"
      desc={
        <span>
          Pour envoyer une candidature à un accompagnateur, il faut avoir
          compléter les premières sections de la candidature. Vous pouvez les
          retrouver dans "Mes prochaines actions".
        </span>
      }
      orientation="horizontal"
      small
      imageSvg
      buttonProps={{
        onClick: () => {
          router.push("./submit-candidacy");
        },
      }}
      imageUrl="/candidat/images/pictograms/mail-send.svg"
      className="w-full"
    />
  );
};
