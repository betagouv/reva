"use client";
import { Alert } from "@codegouvfr/react-dsfr/Alert";
import { Breadcrumb } from "@codegouvfr/react-dsfr/Breadcrumb";
import Link from "next/link";
import { useParams } from "next/navigation";

import { useAuth } from "@/components/auth/auth";
import { EnhancedSectionCard } from "@/components/card/enhanced-section-card/EnhancedSectionCard";
import { useFeatureflipping } from "@/components/feature-flipping/featureFlipping";

import { getRemoteZoneLabel } from "../../../../_components/getRemoteZoneLabel";
import { OrganismDisponiblePourVaeCollectiveToggle } from "../_components/organism-disponible-pour-vae-collective-toggle/OrganismDisponiblePourVaeCollectiveToggle";
import { OrganismVisibilityToggle } from "../_components/organism-visibility-toggle/OrganismVisibilityToggle";
import { useOnRemoteOrganism } from "../on-site/_components/onRemoteOrganism.hook";

export default function RemotePage() {
  const { organism } = useOnRemoteOrganism();

  const { isFeatureActive } = useFeatureflipping();
  const isPerimetreAccompagnementV2Enabled = isFeatureActive(
    "AAP_PERIMETRE_ACCOMPAGNEMENT_V2",
  );

  const { organismId, "maison-mere-id": maisonMereAAPId } = useParams<{
    organismId: string;
    "maison-mere-id": string;
  }>();

  const { isAdmin } = useAuth();

  return (
    <div className="flex flex-col w-full">
      <Breadcrumb
        currentPageLabel={"Accompagnement à distance"}
        segments={[
          isAdmin
            ? {
                label: organism?.maisonMereAAP?.raisonSociale,
                linkProps: {
                  href: `/maison-mere-aap/${maisonMereAAPId}`,
                },
              }
            : {
                label: "Paramètres",
                linkProps: { href: "/agencies-settings-v3" },
              },
        ]}
      />

      <h1>Accompagnement à distance</h1>

      <p>Complétez et/ou modifiez les modalités d’accompagnement à distance.</p>

      <Alert
        className="mt-6 mb-8"
        severity="warning"
        small
        title="Ces modifications seront appliquées à tous les collaborateurs proposant des accompagnements à distance."
        description=""
      />
      <div className="flex flex-col gap-6">
        <EnhancedSectionCard
          title="Informations affichées aux candidats"
          titleIconClass="fr-icon-information-fill"
          isEditable
          status={
            organism?.modaliteAccompagnementRenseigneeEtValide
              ? "COMPLETED"
              : "TO_COMPLETE"
          }
          buttonOnClickHref={`/agencies-settings-v3/${maisonMereAAPId}/organisms/${organismId}/remote/information`}
        >
          <div className="flex flex-col gap-2">
            <div className="font-bold">{organism?.nomPublic}</div>
            <div>
              {organism?.telephone} {organism?.emailContact}
            </div>
            {organism?.siteInternet && (
              <Link
                className="fr-link mr-auto"
                target="_blank"
                href={organism?.siteInternet}
              >
                Site internet
              </Link>
            )}
            <ul className="list-none pl-0">
              {organism?.remoteZones.map((r) => (
                <li key={r}>{getRemoteZoneLabel(r)}</li>
              ))}
            </ul>
          </div>
        </EnhancedSectionCard>
        <EnhancedSectionCard
          title="Périmètre d’accompagnement"
          data-testid="perimetre-accompagnement-card"
          titleIconClass="fr-icon-equalizer-fill"
          isEditable
          buttonOnClickHref={
            isPerimetreAccompagnementV2Enabled
              ? "./perimetre-accompagnement-v2"
              : "./perimetre-accompagnement"
          }
          status={undefined}
        >
          <>
            {!organism?.certifications ||
            organism?.certifications?.length == 0 ? (
              <p>
                Cet organisme n'est pas visible dans les recherches des
                candidats car rattaché à aucune certification.
              </p>
            ) : (
              <p>
                Cet organisme est visible dans les recherches des candidats pour{" "}
                {organism?.certifications?.length} certifications.
              </p>
            )}
          </>
        </EnhancedSectionCard>

        <OrganismDisponiblePourVaeCollectiveToggle
          organismId={organismId}
          ToggleLabel={
            <span>
              Je souhaite activer la <strong>VAE collective</strong> pour
              l'accompagnement à distance.
            </span>
          }
        />
        <OrganismVisibilityToggle
          organismId={organismId}
          label="Je souhaite que l’accompagnement à distance soit disponible dans les résultats de recherche."
        />
      </div>
    </div>
  );
}
