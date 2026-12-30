"use client";
import { Breadcrumb } from "@codegouvfr/react-dsfr/Breadcrumb";

import { useAuth } from "@/components/auth/auth";

import { SelectionPerimetreAccompagnement } from "../../../_components/selection-perimetre-accompagnement/SelectionPerimetreAccompagnement";
import { useOnRemoteOrganism } from "../../../on-site/_components/onRemoteOrganism.hook";

const SelectionPerimetreAccompagnementRemotePage = () => {
  const { isAdmin } = useAuth();
  const { organism } = useOnRemoteOrganism();

  return (
    <div className="flex flex-col w-full">
      <Breadcrumb
        className="mb-2"
        currentPageLabel="Périmètre d’accompagnement via le Formacode"
        segments={[
          isAdmin
            ? {
                label: organism?.maisonMereAAP?.raisonSociale,
                linkProps: {
                  href: `/maison-mere-aap/${organism?.maisonMereAAP?.id}`,
                },
              }
            : {
                label: "Paramètres",
                linkProps: { href: "/agencies-settings-v3" },
              },
          {
            label: "Accompagnement à distance",
            linkProps: { href: "../../" },
          },
          {
            label: "Périmètre d’accompagnement",
            linkProps: { href: "../" },
          },
        ]}
      />
      <SelectionPerimetreAccompagnement
        organismId={organism?.id}
        backButtonUrl="../"
      />
    </div>
  );
};

export default SelectionPerimetreAccompagnementRemotePage;
