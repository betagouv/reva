import { createModal } from "@codegouvfr/react-dsfr/Modal";

export const resetPerimetreModal = createModal({
  id: "reset-perimetre-accompagnement-modal",
  isOpenedByDefault: false,
});

export const ResetPerimetreModal = ({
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
