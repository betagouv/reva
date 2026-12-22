import { CandidacyUseCandidateForDashboard } from "../dashboard.hooks";
import { SelectOrganismTile } from "../tiles/SelectOrganismTile";
import { SubmitCandidacyTileV2 } from "../tiles/SubmitCandidacyTileV2";
import { TrainingTileV2 } from "../tiles/TrainingTileV2";

export const Accompagnement = ({
  candidacy,
  candidacyAlreadySubmitted,
  canSubmitCandidacy,
}: {
  candidacy: CandidacyUseCandidateForDashboard;
  candidacyAlreadySubmitted: boolean;
  canSubmitCandidacy: boolean;
}) => {
  return (
    <div className="flex flex-col gap-6">
      <div className="mb-4 flex flex-col px-4 py-6 bg-dsfr-light-decisions-background-background-alt-blue-france shadow-[0_2px_6px_0_rgba(0,0,18,0.16)]">
        <div>
          <p className="mb-4">
            Un expert de la VAE peut vous aider à rédiger vos dossiers, à
            préparer votre passage devant le jury et vous guider à chaque étape
            de votre parcours.
          </p>
          <p className="mb-4 font-bold">Comment obtenir un accompagnement ?</p>
          <ol>
            <li>Choisissez un accompagnateur directement sur France VAE. </li>
            <li>
              Définissez avec lui votre parcours, qui peut inclure un
              accompagnement et des formations.{" "}
            </li>
            <li>
              Le financement se fait en dehors de France VAE. Vous pouvez par
              exemple mobiliser votre Compte Personnel de Formation.{" "}
            </li>
          </ol>
          <p>
            Vous pouvez aussi réaliser toutes les démarches de votre parcours
            seul. Dans ce cas, les frais de passage devant le jury et les
            éventuelles formations complémentaires restent entièrement à votre
            charge.
          </p>
          <div className="flex items-center justify-end gap-4">
            <a
              className="fr-link fr-icon-information-fill fr-link--icon-left"
              href="https://vae.gouv.fr/savoir-plus/articles/qui-accompagne-a-la-vae/"
              target="_blank"
            >
              En savoir plus
            </a>
          </div>
        </div>
      </div>
      <SelectOrganismTile organism={candidacy.organism} />
      <SubmitCandidacyTileV2
        candidacyAlreadySubmitted={candidacyAlreadySubmitted}
        canSubmitCandidacy={canSubmitCandidacy}
      />
      <TrainingTileV2
        candidacyStatus={candidacy.status}
        firstAppointmentOccuredAt={candidacy.firstAppointmentOccuredAt}
      />
    </div>
  );
};
