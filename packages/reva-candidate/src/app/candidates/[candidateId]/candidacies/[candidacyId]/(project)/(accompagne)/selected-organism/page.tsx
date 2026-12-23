"use client";

import Breadcrumb from "@codegouvfr/react-dsfr/Breadcrumb";
import Button from "@codegouvfr/react-dsfr/Button";
import { redirect, useRouter } from "next/navigation";

import { Panel } from "@/components/layout/Panel";
import { OrganismCard } from "@/components/legacy/organisms/OrganismCard/OrganismCard";
import { graphqlErrorToast } from "@/components/toast/toast";

import { useSelectedOrganism } from "./selected-organism.hooks";

export default function SelectedOrganismPage() {
  const router = useRouter();
  const { organism, unselectOrganism } = useSelectedOrganism();

  if (organism === null) {
    redirect("../set-organism");
  }

  if (!organism) {
    return null;
  }

  const handleUnselectOrganism = async () => {
    try {
      await unselectOrganism.mutateAsync();
      router.push("../?tab=accompagnement");
    } catch (error) {
      graphqlErrorToast(error);
    }
  };

  return (
    <Panel>
      <div className="flex flex-col w-full">
        <Breadcrumb
          currentPageLabel="Accompagnateur sélectionné"
          className="mb-0"
          segments={[
            {
              label: "Ma candidature",
              linkProps: {
                href: "../",
              },
            },
          ]}
        />
        <h1 className="mt-2 mb-6">Accompagnateur sélectionné</h1>

        <OrganismCard organism={organism}>
          <div className="flex gap-4">
            <Button
              priority="secondary"
              size="small"
              iconId="fr-icon-refresh-line"
              iconPosition="left"
              linkProps={{ href: "../set-organism" }}
            >
              Changer d'accompagnateur
            </Button>
            <Button
              priority="secondary"
              size="small"
              iconId="fr-icon-delete-bin-line"
              iconPosition="left"
              onClick={handleUnselectOrganism}
              disabled={unselectOrganism.isPending}
            >
              Supprimer le choix de l’accompagnateur
            </Button>
          </div>
        </OrganismCard>

        <Button
          className="mt-12"
          priority="secondary"
          linkProps={{ href: "../" }}
        >
          Retour
        </Button>
      </div>
    </Panel>
  );
}
