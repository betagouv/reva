"use client";

import { Alert } from "@codegouvfr/react-dsfr/Alert";
import Button from "@codegouvfr/react-dsfr/Button";
import { createModal } from "@codegouvfr/react-dsfr/Modal";
import FlowSettings from "@codegouvfr/react-dsfr/picto/FlowSettings";
import { Tile } from "@codegouvfr/react-dsfr/Tile";
import { useRouter } from "next/navigation";

import { SmallNotice } from "@/components/small-notice/SmallNotice";
import { graphqlErrorToast } from "@/components/toast/toast";

import { usePerimetreAccompagnementChoice } from "./perimetreAccompagnementChoice.hook";

const selectAllCertificationsModal = createModal({
  id: "select-all-certifications-modal",
  isOpenedByDefault: false,
});

const resetPerimetreModal = createModal({
  id: "reset-perimetre-accompagnement-modal",
  isOpenedByDefault: false,
});

export const PerimetreAccompagnementChoice = ({
  organismId,
}: {
  organismId: string;
}) => {
  const {
    status,
    organismLabel,
    canManageBranches,
    conventionCollectives,
    hasFormacodesAndDegrees,
    organismCertificationsCount,
    franceVaeCertificationsCount,
    selectAllFormacodesAndDegreesForOrganism,
    resetFormacodesAndDegreesForOrganism,
  } = usePerimetreAccompagnementChoice({ organismId });
  const router = useRouter();

  const handleSelectAllCertificationsConfirmation = async () => {
    try {
      await selectAllFormacodesAndDegreesForOrganism();
      router.push("./selection-perimetre-accompagnement/");
    } catch (e) {
      graphqlErrorToast(e);
    }
  };

  const handleResetPerimetreConfirmation = async () => {
    try {
      await resetFormacodesAndDegreesForOrganism();
      resetPerimetreModal.close();
    } catch (e) {
      graphqlErrorToast(e);
    }
  };

  return (
    <div className="flex flex-col flex-1 mt-6">
      {status === "error" && (
        <Alert
          className="mb-6"
          severity="error"
          title="Une erreur est survenue pendant la récupération du périmètre d'accompagnement."
        />
      )}

      <div className="flex gap-6 flex-col md:flex-row md:items-start">
        <div className="flex flex-col flex-1 gap-10">
          {status === "success" &&
            (hasFormacodesAndDegrees ? (
              <div className="flex flex-col">
                <CertificationsCoverageBlock
                  organismCertificationsCount={organismCertificationsCount}
                  franceVaeCertificationsCount={franceVaeCertificationsCount}
                />
                <ResetPerimetreBlock onResetClick={resetPerimetreModal.open} />
              </div>
            ) : (
              <PerimetreChoiceTiles
                onSelectAllCertificationsClick={
                  selectAllCertificationsModal.open
                }
              />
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

      <SelectAllCertificationsModal
        franceVaeCertificationsCount={franceVaeCertificationsCount}
        onConfirm={handleSelectAllCertificationsConfirmation}
      />

      <ResetPerimetreModal
        organismLabel={organismLabel}
        onConfirm={handleResetPerimetreConfirmation}
      />
    </div>
  );
};

const SelectAllCertificationsModal = ({
  franceVaeCertificationsCount,
  onConfirm,
}: {
  franceVaeCertificationsCount: number;
  onConfirm: () => void;
}) => (
  <selectAllCertificationsModal.Component
    title="Se positionner sur la totalité du périmètre d’accompagnement"
    size="large"
    buttons={[
      { priority: "secondary", children: "Annuler" },
      {
        type: "button",
        priority: "primary",
        onClick: onConfirm,
        children: "Confirmer",
      },
    ]}
  >
    <p>
      Positionner votre organisme sur la totalité du périmètre d’accompagnement
      signifie que vous vous engagez à pouvoir accompagner des candidats sur
      l’ensemble des certifications référencées sur France VAE.
    </p>
    <p>
      Toute nouvelle certification ajoutée au référentiel France VAE sera
      automatiquement incluse dans votre périmètre d’accompagnement.
    </p>
    <p>
      A ce jour,{" "}
      <strong>
        France VAE compte {franceVaeCertificationsCount} certifications
      </strong>{" "}
      accessibles à tous les accompagnateurs.
    </p>
    <p className="mb-0">
      Confirmez-vous le positionnement de cet organisme sur la totalité du
      périmètre d’accompagnement ?
    </p>
  </selectAllCertificationsModal.Component>
);

const ResetPerimetreModal = ({
  organismLabel,
  onConfirm,
}: {
  organismLabel: string;
  onConfirm: () => void;
}) => (
  <resetPerimetreModal.Component
    title="Réinitialiser le référencement de cet organisme"
    iconId="fr-icon-warning-fill"
    size="large"
    buttons={[
      { priority: "secondary", children: "Annuler" },
      {
        type: "button",
        priority: "primary",
        doClosesModal: false,
        onClick: onConfirm,
        children: "Confirmer",
      },
    ]}
  >
    <p>
      Vous vous apprêtez à réinitialiser le périmètre d’accompagnement de
      l’organisme <strong>{organismLabel}</strong>.
    </p>
    <p>
      Tous les choix effectués précédemment seront définitivement perdus.
      <br />
      Cet organisme n’apparaîtra plus dans aucune recherche d’accompagnateur
      pour le candidat tant que le périmètre ne sera pas à nouveau défini.
    </p>
    <p className="mb-0">
      Confirmer le choix de réinitialiser le référencement de cet organisme ?
    </p>
  </resetPerimetreModal.Component>
);

const ResetPerimetreBlock = ({
  onResetClick,
}: {
  onResetClick: () => void;
}) => (
  <div
    data-testid="reset-perimetre-block"
    className="flex flex-col gap-4 py-4 border-b border-dsfr-light-decisions-border-border-default-grey"
  >
    <div className="flex flex-col gap-2 px-4">
      <p className="m-0">
        Vous souhaitez reprendre ce référencement depuis le début ? Vous pouvez
        réinitialiser votre périmètre d’accompagnement.
      </p>
      <div className="flex items-start text-xs text-dsfr-light-text-mention-grey">
        <span
          className="fr-icon-warning-fill fr-icon--sm mr-2"
          aria-hidden="true"
        />
        <p className="m-0 text-xs">
          Attention : les choix effectués précédemment seront définitivement
          perdus.
          <br />
          Si vous souhaitez les garder, vous pouvez choisir d’affiner le
          référencement ci-dessus.
        </p>
      </div>
    </div>
    <div className="flex justify-end">
      <Button
        type="button"
        priority="tertiary no outline"
        size="small"
        onClick={onResetClick}
      >
        Réinitialiser le référencement
      </Button>
    </div>
  </div>
);

const CertificationsCoverageBlock = ({
  organismCertificationsCount,
  franceVaeCertificationsCount,
}: {
  organismCertificationsCount: number;
  franceVaeCertificationsCount: number;
}) => (
  <div
    data-testid="certifications-coverage-block"
    className="flex flex-col gap-4 py-4 border-y border-dsfr-light-decisions-border-border-default-grey"
  >
    <div className="flex flex-col gap-2 px-4">
      <p className="m-0">
        Cet organisme couvre {organismCertificationsCount} certifications sur
        les {franceVaeCertificationsCount} référencées par France VAE.
      </p>
      <p className="m-0 text-xs text-dsfr-light-text-mention-grey">
        Les candidats ayant sélectionné l’une de ces certifications retrouveront
        cet organisme dans leur recherche d’accompagnateur.
      </p>
    </div>
    <div className="flex justify-end">
      <Button
        priority="secondary"
        size="small"
        linkProps={{ href: "./selection-perimetre-accompagnement/" }}
      >
        Affiner le référencement
      </Button>
    </div>
  </div>
);

const PerimetreChoiceTiles = ({
  onSelectAllCertificationsClick,
}: {
  onSelectAllCertificationsClick: () => void;
}) => (
  <div className="grid grid-cols-2 gap-6">
    <Tile
      title="Se positionner sur la totalité du périmètre"
      desc="Vous souhaitez vous positionner sur toutes les certifications couvertes par France VAE."
      detail="Visualisez et confirmez le périmètre"
      imageUrl="/admin2/images/pictograms/flow-all.svg"
      enlargeLinkOrButton
      buttonProps={{
        type: "button",
        onClick: onSelectAllCertificationsClick,
      }}
    />
    <Tile
      title="Paramètrer un positionnement affiné"
      desc="Vous souhaitez choisir une sélection plus restreinte de certifications à l’aide du Formacode et des niveaux."
      detail="Sélectionnez votre périmètre"
      pictogram={<FlowSettings />}
      enlargeLinkOrButton
      linkProps={{ href: "./selection-perimetre-accompagnement/" }}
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
