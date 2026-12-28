"use client";

import { Alert } from "@codegouvfr/react-dsfr/Alert";
import { Breadcrumb } from "@codegouvfr/react-dsfr/Breadcrumb";
import { Highlight } from "@codegouvfr/react-dsfr/Highlight";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { EnhancedSectionCard } from "@/components/card/enhanced-section-card/EnhancedSectionCard";
import { useFeatureflipping } from "@/components/feature-flipping/featureFlipping";
import { graphqlErrorToast } from "@/components/toast/toast";

import { OrganismDisponiblePourVaeCollectiveToggle } from "../_components/organism-disponible-pour-vae-collective-toggle/OrganismDisponiblePourVaeCollectiveToggle";
import { OrganismVisibilityToggle } from "../_components/organism-visibility-toggle/OrganismVisibilityToggle";

import { DeleteLieuAccueilTile } from "./_components/delete-lieu-accueil-tile/DeleteLieuAccueilTile";
import { useOnSiteOrganism } from "./_components/onSiteOrganism.hook";

export default function OnSitePage() {
  const {
    organism,
    organismId,
    organismName,
    maisonMereAAPId,
    isAdmin,
    deleteLieuAccueil,
  } = useOnSiteOrganism();

  const router = useRouter();

  const { isFeatureActive } = useFeatureflipping();
  const isPerimetreAccompagnementV2Enabled = isFeatureActive(
    "AAP_PERIMETRE_ACCOMPAGNEMENT_V2",
  );

  if (!organism) return null;

  const isLieuAccueilInformationComplete =
    organism.nomPublic &&
    organism.adresseNumeroEtNomDeRue &&
    organism.adresseVille &&
    organism.adresseCodePostal &&
    organism.telephone &&
    organism.emailContact;

  const handleDeleteLieuAccueilConfirmation = async () => {
    try {
      await deleteLieuAccueil.mutateAsync(organismId);
      if (isAdmin) {
        router.push(`/agencies-settings-v3/${maisonMereAAPId}/organisms`);
      } else {
        router.push(`/agencies-settings-v3/`);
      }
    } catch (error) {
      console.error(error);
      graphqlErrorToast(error);
    }
  };

  return (
    <div className="flex flex-col w-full">
      <Breadcrumb
        currentPageLabel={organismName}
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

      <h1>{organismName}</h1>

      <p>
        Complétez et/ou modifiez les modalités d’accompagnement en présentiel de
        ce lieu d’accueil.
      </p>

      <Alert
        className="mt-6 mb-8"
        severity="warning"
        small
        title="Ces modifications seront appliquées à tous les collaborateurs proposant des accompagnements sur ce lieu d'accueil."
        description=""
      />
      <div className="flex flex-col gap-6">
        <EnhancedSectionCard
          title="Informations affichées aux candidats"
          titleIconClass="fr-icon-information-fill"
          isEditable
          status={
            isLieuAccueilInformationComplete ? "COMPLETED" : "TO_COMPLETE"
          }
          buttonOnClickHref={`/agencies-settings-v3/${maisonMereAAPId}/organisms/${organismId}/on-site/information`}
        >
          <div className="flex flex-col gap-2">
            <div className="font-bold">{organism.nomPublic}</div>
            <div>
              {organism.adresseNumeroEtNomDeRue} {organism.adresseCodePostal}{" "}
              {organism.adresseVille}
              <br />
              {organism.adresseInformationsComplementaires && (
                <>
                  {organism.adresseInformationsComplementaires}
                  <br />
                </>
              )}
              {organism.telephone} {organism.emailContact}
            </div>
            {organism.siteInternet && (
              <Link
                className="fr-link mr-auto"
                target="_blank"
                href={organism.siteInternet}
              >
                Site internet
              </Link>
            )}
            {organism.conformeNormesAccessibilite === "CONFORME" && (
              <Highlight
                classes={{
                  content: "mb-0",
                }}
              >
                Accessible PMR
              </Highlight>
            )}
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
              Je souhaite activer la <strong>VAE collective</strong> dans ce
              lieu d'accueil.
            </span>
          }
        />

        <OrganismVisibilityToggle
          organismId={organismId}
          label="Je souhaite que ce lieu d'accueil soit disponible dans les résultats de recherche."
        />
        <DeleteLieuAccueilTile
          classname="mt-2"
          lieuAccueilLabel={organism.nomPublic || organism.label}
          onDeleteLieuAccueilConfirmation={handleDeleteLieuAccueilConfirmation}
          lieuAccueilHasCandidacies={organism.hasCandidacies}
        />
      </div>
    </div>
  );
}
