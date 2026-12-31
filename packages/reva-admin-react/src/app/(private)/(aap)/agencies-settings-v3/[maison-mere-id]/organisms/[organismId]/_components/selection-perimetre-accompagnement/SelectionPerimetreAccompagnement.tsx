"use client";
import { Accordion } from "@codegouvfr/react-dsfr/Accordion";
import { Alert } from "@codegouvfr/react-dsfr/Alert";
import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

import { FormButtons } from "@/components/form/form-footer/FormButtons";
import { graphqlErrorToast, successToast } from "@/components/toast/toast";

import { ResourcesBlock } from "../resources-block/ResourcesBlock";

import { FormacodesDegreesTable } from "./_components/formacodes-degrees-table/FormacodesDegreesTable";
import { MainDomainAccordion } from "./_components/main-domain-accordion/MainDomainAccordion";
import { useSelectionPerimetreAccompagnement } from "./selectionPerimetreAccompagnement.hook";

const schema = z.object({
  domains: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      mainDomainCode: z.string(),
      subDomains: z.array(
        z.object({
          id: z.string(),
          label: z.string(),
          degrees: z.array(
            z.object({
              id: z.string(),
              level: z.number(),
              checked: z.boolean(),
            }),
          ),
        }),
      ),
    }),
  ),
});

type SelectionPerimetreAccompagnementFormData = z.infer<typeof schema>;

export const SelectionPerimetreAccompagnement = ({
  organismId,
  backButtonUrl,
}: {
  organismId: string;
  backButtonUrl: string;
}) => {
  const router = useRouter();

  const {
    mainDomains,
    domains,
    status,
    updateFormacodesAndDegreesForOrganism,
  } = useSelectionPerimetreAccompagnement({ organismId });

  const {
    control,
    reset,
    handleSubmit,
    formState: { isDirty, isSubmitting },
  } = useForm<SelectionPerimetreAccompagnementFormData>({
    resolver: standardSchemaResolver(schema),
    defaultValues: { domains: [] },
  });

  useEffect(() => reset({ domains }), [domains, reset]);

  const handleFormSubmit = handleSubmit(async ({ domains }) => {
    const formacodesAndDegrees = domains
      .flatMap(({ subDomains }) => subDomains)
      .flatMap(({ id: formacodeId, degrees }) =>
        degrees
          .filter(({ checked }) => checked)
          .map(({ id: degreeId }) => ({ formacodeId, degreeId })),
      );

    try {
      await updateFormacodesAndDegreesForOrganism(formacodesAndDegrees);
      successToast("modifications enregistrées");
      router.push(backButtonUrl);
    } catch (e) {
      graphqlErrorToast(e);
    }
  });

  return (
    <form className="flex flex-col flex-1" onSubmit={handleFormSubmit}>
      <h1>Périmètre d’accompagnement via le Formacode</h1>

      <div className="flex gap-6 flex-col md:flex-row md:items-start mt-6">
        <div className="flex flex-col flex-1 min-w-0">
          {status === "error" && (
            <Alert
              severity="error"
              title="Une erreur est survenue pendant la récupération du périmètre d'accompagnement."
            />
          )}
          {status === "success" && (
            <>
              <p>
                Sélectionnez les niveaux souhaités par descripteur du Formacode
                :
              </p>
              {mainDomains.map((mainDomain) => (
                <MainDomainAccordion
                  key={mainDomain.id}
                  label={mainDomain.label}
                >
                  {domains.map(
                    (domain, index) =>
                      domain.mainDomainCode === mainDomain.code && (
                        <Accordion key={domain.id} label={domain.label}>
                          <Controller
                            control={control}
                            name={`domains.${index}.subDomains`}
                            render={({ field: { value, onChange } }) => (
                              <FormacodesDegreesTable
                                className="md:[&>table]:!table md:[&_th:first-child]:w-full"
                                value={value ?? []}
                                onChange={onChange}
                              />
                            )}
                          />
                        </Accordion>
                      ),
                  )}
                </MainDomainAccordion>
              ))}
            </>
          )}
        </div>
        <ResourcesBlock />
      </div>

      <div className="mt-auto">
        <FormButtons
          backUrl={backButtonUrl}
          formState={{ isDirty, isSubmitting }}
          hideResetButton
        />
      </div>
    </form>
  );
};
