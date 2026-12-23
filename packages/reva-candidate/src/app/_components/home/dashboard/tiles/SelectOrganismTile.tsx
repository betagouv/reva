import Tile from "@codegouvfr/react-dsfr/Tile";
import { useRouter } from "next/navigation";

import { OrganismUseCandidateForDashboard } from "../dashboard.hooks";

export const SelectOrganismTile = ({
  organism,
}: {
  organism: OrganismUseCandidateForDashboard;
}) => {
  const router = useRouter();

  const organismName = organism
    ? organism.nomPublic || organism.label
    : "Choisir un accompagnateur";
  const organismEmail = organism
    ? organism.emailContact || organism.contactAdministrativeEmail
    : "";
  const organismPhone = organism
    ? organism.telephone || organism.contactAdministrativePhone
    : "";
  const organismAddress = organism
    ? [
        organism.adresseNumeroEtNomDeRue,
        organism.adresseCodePostal,
        organism.adresseVille,
      ]
        .filter(Boolean)
        .join(", ")
    : "";

  return (
    <Tile
      data-testid="select-organism-tile"
      title={organismName}
      desc={
        <>
          <p>{organismAddress}</p>
          <p>{organismEmail}</p>
          <p>{organismPhone}</p>
        </>
      }
      orientation="horizontal"
      small
      imageSvg
      buttonProps={{
        onClick: () => {
          router.push(organism ? "./selected-organism" : "./set-organism");
        },
      }}
      imageUrl="/candidat/images/pictograms/human-cooperation.svg"
      className="w-full"
      detail={<span>Consulter et modifier</span>}
    />
  );
};
