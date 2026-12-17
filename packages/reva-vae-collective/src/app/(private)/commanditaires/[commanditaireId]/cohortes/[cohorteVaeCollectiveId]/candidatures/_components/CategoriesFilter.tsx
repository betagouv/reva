"use client";
import { Accordion } from "@codegouvfr/react-dsfr/Accordion";
import { Checkbox } from "@codegouvfr/react-dsfr/Checkbox";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export const CATEGORIE_SEARCH_PARAM = "categorie";
export const WITHOUT_CATEGORIE_SEARCH_PARAM = "sansCategorie";

type CategoriesFilterProps = {
  categories: { id: string; nom: string }[];
  selectedCategorieIds: string[];
  includeCandidaciesWithoutCategorie: boolean;
};

export const CategoriesFilter = ({
  categories,
  selectedCategorieIds,
  includeCandidaciesWithoutCategorie,
}: CategoriesFilterProps) => {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  const pushQueryParams = (
    updateQueryParams: (params: URLSearchParams) => void,
  ) => {
    const queryParams = new URLSearchParams(searchParams);
    updateQueryParams(queryParams);
    queryParams.delete("page");
    router.push(`${pathname}?${queryParams.toString()}`);
  };

  const handleCategorieChange = (categorieId: string, checked: boolean) =>
    pushQueryParams((queryParams) => {
      const categorieIds = checked
        ? [...selectedCategorieIds, categorieId]
        : selectedCategorieIds.filter((id) => id !== categorieId);

      queryParams.delete(CATEGORIE_SEARCH_PARAM);
      categorieIds.forEach((id) =>
        queryParams.append(CATEGORIE_SEARCH_PARAM, id),
      );
    });

  const handleWithoutCategorieChange = (checked: boolean) =>
    pushQueryParams((queryParams) => {
      if (checked) {
        queryParams.set(WITHOUT_CATEGORIE_SEARCH_PARAM, "true");
      } else {
        queryParams.delete(WITHOUT_CATEGORIE_SEARCH_PARAM);
      }
    });

  return (
    <Accordion
      label="Catégories"
      defaultExpanded
      className="bg-white shadow-[0px_6px_18px_0px_rgba(0,0,18,0.16)]"
    >
      <Checkbox
        small
        className="mb-0"
        legend="Filtrer par catégorie"
        classes={{ legend: "fr-sr-only" }}
        options={[
          ...categories.map((categorie) => ({
            label: categorie.nom,
            nativeInputProps: {
              checked: selectedCategorieIds.includes(categorie.id),
              onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
                handleCategorieChange(categorie.id, event.target.checked),
            },
          })),
          {
            label: "Sans catégorie",
            nativeInputProps: {
              checked: includeCandidaciesWithoutCategorie,
              onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
                handleWithoutCategorieChange(event.target.checked),
            },
          },
        ]}
      />
    </Accordion>
  );
};
