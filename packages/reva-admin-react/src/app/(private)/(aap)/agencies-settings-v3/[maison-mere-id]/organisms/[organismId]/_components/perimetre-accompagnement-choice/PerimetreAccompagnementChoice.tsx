"use client";

import { Alert } from "@codegouvfr/react-dsfr/Alert";
import Button from "@codegouvfr/react-dsfr/Button";
import FlowSettings from "@codegouvfr/react-dsfr/picto/FlowSettings";
import { Tile } from "@codegouvfr/react-dsfr/Tile";

import { SmallNotice } from "@/components/small-notice/SmallNotice";

import { usePerimetreAccompagnementChoice } from "./perimetreAccompagnementChoice.hook";

export const PerimetreAccompagnementChoice = ({
  organismId,
}: {
  organismId: string;
}) => {
  const {
    status,
    canManageBranches,
    conventionCollectives,
    hasFormacodesAndDegrees,
    organismCertificationsCount,
    franceVaeCertificationsCount,
  } = usePerimetreAccompagnementChoice({ organismId });

  return (
    <div className="flex flex-col flex-1 mt-6">
      {status === "error" && (
        <Alert
          className="mb-6"
          severity="error"
          title="Une erreur est survenue pendant la récupération du périmètre d'accompagnement."
        />
      )}

      <div className="flex gap-6 items-start">
        <div className="flex flex-col flex-1 gap-10">
          {status === "success" &&
            (hasFormacodesAndDegrees ? (
              <CertificationsCoverageBlock
                organismCertificationsCount={organismCertificationsCount}
                franceVaeCertificationsCount={franceVaeCertificationsCount}
              />
            ) : (
              <PerimetreChoiceTiles />
            ))}

          {canManageBranches && (
            <BranchesBlock conventionCollectives={conventionCollectives} />
          )}
        </div>

        <RessourcesBlock />
      </div>

      <div className="mt-12">
        <Button priority="secondary" linkProps={{ href: "../" }}>
          Retour
        </Button>
      </div>
    </div>
  );
};

const CertificationsCoverageBlock = ({
  organismCertificationsCount,
  franceVaeCertificationsCount,
}: {
  organismCertificationsCount: number;
  franceVaeCertificationsCount: number;
}) => (
  <div
    data-testid="certifications-coverage-block"
    className="flex flex-col gap-2 px-4 py-4 border-y border-dsfr-light-decisions-border-border-default-grey"
  >
    <p className="m-0">
      Cet organisme couvre {organismCertificationsCount} certifications sur les{" "}
      {franceVaeCertificationsCount} référencées par France VAE.
    </p>
    <p className="m-0 text-xs text-dsfr-light-text-mention-grey">
      Les candidats ayant sélectionné l’une de ces certifications retrouveront
      cet organisme dans leur recherche d’accompagnateur.
    </p>
  </div>
);

const PerimetreChoiceTiles = () => (
  <div className="grid grid-cols-2 gap-6">
    <Tile
      title="Se positionner sur la totalité du périmètre"
      desc="Vous souhaitez vous positionner sur toutes les certifications couvertes par France VAE."
      detail="Visualisez et confirmez le périmètre"
      imageUrl="/admin2/images/pictograms/flow-all.svg"
      enlargeLinkOrButton
      buttonProps={{
        type: "button",
        onClick: () => {},
      }}
    />
    <Tile
      title="Paramètrer un positionnement affiné"
      desc="Vous souhaitez choisir une sélection plus restreinte de certifications à l’aide du Formacode et des niveaux."
      detail="Sélectionnez votre périmètre"
      pictogram={<FlowSettings />}
      enlargeLinkOrButton
      buttonProps={{
        type: "button",
        onClick: () => {},
      }}
    />
  </div>
);

const BranchesBlock = ({
  conventionCollectives,
}: {
  conventionCollectives: { id: string; label: string }[];
}) => (
  <div
    data-testid="branches-block"
    className="flex flex-col gap-2 p-4 border border-dsfr-light-decisions-border-border-default-grey"
  >
    <p className="m-0">
      Suite à une contractualisation avec un certificateur, cet organisme
      apparaît également dans les recherches des candidats pour les
      certifications suivantes :
    </p>
    <ul className="flex flex-col list-none p-0 m-0">
      {conventionCollectives.map((ccn) => (
        <li
          className="py-2 px-4 border-b border-dsfr-light-decisions-border-border-default-grey first:border-t"
          key={ccn.id}
        >
          {ccn.label}
        </li>
      ))}
    </ul>
    <SmallNotice>
      <span className="text-sm inline font-normal">
        Pour plus d’informations contactez le{" "}
        <a href="https://francevae.crisp.help/fr/?contact" target="_blank">
          support France VAE
        </a>
        .
      </span>
    </SmallNotice>
  </div>
);

const RessourcesBlock = () => (
  <div
    data-testid="ressources-block"
    className="flex flex-col gap-6 w-[282px] shrink-0 px-4 pt-4 pb-8 bg-dsfr-light-decisions-background-background-alt-blue-france"
  >
    <p className="m-0 text-xl font-bold">Ressources :</p>
    <p className="m-0 text-sm">
      <a
        className="fr-link text-sm"
        href="https://francevae.notion.site/Guide-de-s-lection-des-domaines-d-accompagnement-bdd100b69ece834fb86781d517883537"
        target="_blank"
      >
        Comprendre le Formacode sur France VAE
      </a>
    </p>
    <p className="m-0 text-sm">
      <a
        className="fr-link text-sm"
        href="https://www.data.gouv.fr/datasets/formacode-r-version-14-thesaurus-de-loffre-de-formation-et-de-certification"
        target="_blank"
      >
        Consulter la nomenclature du Formacode
      </a>
    </p>
    <hr className="pb-0" />
    <p className="m-0 text-sm">
      <a
        className="fr-link text-sm"
        href="https://scribehow.com/o/BKyFuGicTyWaF4_KfL-uQA/viewer/Parametres_de_compte_de_lespace_professionnel_AAP__L1t9XG60QgORY97mqc-7tw"
        target="_blank"
      >
        Guide pas à pas
      </a>
    </p>
  </div>
);
