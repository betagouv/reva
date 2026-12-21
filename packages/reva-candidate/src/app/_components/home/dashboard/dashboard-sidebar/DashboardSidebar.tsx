import Button from "@codegouvfr/react-dsfr/Button";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { CandidacyUseCandidateForDashboard } from "../dashboard.hooks";

import { AppointmentTiles } from "./appointments/AppointmentTiles";
import { ContactTiles } from "./contacts/ContactTiles";
import { NextActionTiles } from "./next-actions/NextActionTiles";

export const DashboardSidebar = ({
  candidacy,
  className,
  hideAccompagnementCard = false,
}: {
  candidacy: CandidacyUseCandidateForDashboard;
  className?: string;
  hideAccompagnementCard?: boolean;
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const openAccompagnementTab = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", "accompagnement");
    router.push(`${pathname}?${params.toString()}`);
  };

  return (
    <div
      className={`flex flex-col gap-y-8 ${className || ""}`}
      data-testid="dashboard-sidebar"
    >
      <NextActionTiles candidacy={candidacy} />
      {!hideAccompagnementCard && (
        <div className="mb-6 flex flex-col px-4 py-6 bg-dsfr-light-decisions-background-background-alt-blue-france shadow-[0_2px_6px_0_rgba(0,0,18,0.16)]">
          <h6>
            <span className="fr-icon--xl fr-icon-group-fill mr-2" />
            Accompagnement
          </h6>

          <div>
            <p className="mb-2 font-bold">Besoin d’aide dans vos démarches ?</p>
            <p className="mb-4">
              Un expert de la VAE peut vous aider à rédiger vos dossiers, à
              préparer votre passage devant le jury et vous guider à chaque
              étape de votre parcours.
            </p>

            <div className="flex items-center justify-between gap-4">
              <Button onClick={openAccompagnementTab}>Faire une demande</Button>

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
      )}
      <AppointmentTiles candidacy={candidacy} />
      <ContactTiles candidacy={candidacy} />
    </div>
  );
};
