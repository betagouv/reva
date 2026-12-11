"use server";

import { revalidatePath } from "next/cache";

import { getAccessTokenFromCookie } from "@/helpers/auth/get-access-token-from-cookie/getAccessTokenFromCookie";
import { throwUrqlErrors } from "@/helpers/graphql/throw-urql-errors/throwUrqlErrors";
import { client } from "@/helpers/graphql/urql-client/urqlClient";

import { graphql } from "@/graphql/generated";

const getCohorteByIdQuery = graphql(`
  query getCohorteByIdForCategoriesPage(
    $commanditaireVaeCollectiveId: ID!
    $cohorteVaeCollectiveId: ID!
  ) {
    vaeCollective_getCohorteVaeCollectiveById(
      commanditaireVaeCollectiveId: $commanditaireVaeCollectiveId
      cohorteVaeCollectiveId: $cohorteVaeCollectiveId
    ) {
      id
      nom
      categories {
        id
        nom
      }
    }
  }
`);

const createCategorieMutation = graphql(`
  mutation createCategorieCohorteVaeCollective(
    $commanditaireVaeCollectiveId: ID!
    $cohorteVaeCollectiveId: ID!
    $nomCategorie: String!
  ) {
    vaeCollective_createCategorieCohorteVaeCollective(
      commanditaireVaeCollectiveId: $commanditaireVaeCollectiveId
      cohorteVaeCollectiveId: $cohorteVaeCollectiveId
      nomCategorie: $nomCategorie
    ) {
      id
    }
  }
`);

const deleteCategorieMutation = graphql(`
  mutation deleteCategorieCohorteVaeCollective(
    $commanditaireVaeCollectiveId: ID!
    $cohorteVaeCollectiveId: ID!
    $categorieCohorteVaeCollectiveId: ID!
  ) {
    vaeCollective_deleteCategorieCohorteVaeCollective(
      commanditaireVaeCollectiveId: $commanditaireVaeCollectiveId
      cohorteVaeCollectiveId: $cohorteVaeCollectiveId
      categorieCohorteVaeCollectiveId: $categorieCohorteVaeCollectiveId
    )
  }
`);

type FormState = {
  errors?: {
    nomCategorie?: { message: string };
  };
};

export const getCohorteById = async (
  commanditaireVaeCollectiveId: string,
  cohorteVaeCollectiveId: string,
) => {
  const accessToken = await getAccessTokenFromCookie();

  const result = throwUrqlErrors(
    await client.query(
      getCohorteByIdQuery,
      {
        commanditaireVaeCollectiveId,
        cohorteVaeCollectiveId,
      },
      {
        fetchOptions: {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      },
    ),
  );

  return result.data?.vaeCollective_getCohorteVaeCollectiveById;
};

export const createCategorie = async (
  _state: FormState,
  formData: FormData,
): Promise<FormState> => {
  const commanditaireVaeCollectiveId = String(formData.get("commanditaireId"));
  const cohorteVaeCollectiveId = String(formData.get("cohorteVaeCollectiveId"));
  const nomCategorie = String(formData.get("nomCategorie") ?? "").trim();

  if (!nomCategorie) {
    return {
      errors: { nomCategorie: { message: "Merci de remplir ce champ" } },
    };
  }

  const accessToken = await getAccessTokenFromCookie();

  throwUrqlErrors(
    await client.mutation(
      createCategorieMutation,
      {
        commanditaireVaeCollectiveId,
        cohorteVaeCollectiveId,
        nomCategorie,
      },
      {
        fetchOptions: {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      },
    ),
  );

  revalidatePath(
    `/commanditaires/${commanditaireVaeCollectiveId}/cohortes/${cohorteVaeCollectiveId}/categories`,
  );

  return {};
};

export const deleteCategorie = async ({
  commanditaireVaeCollectiveId,
  cohorteVaeCollectiveId,
  categorieCohorteVaeCollectiveId,
}: {
  commanditaireVaeCollectiveId: string;
  cohorteVaeCollectiveId: string;
  categorieCohorteVaeCollectiveId: string;
}) => {
  const accessToken = await getAccessTokenFromCookie();

  throwUrqlErrors(
    await client.mutation(
      deleteCategorieMutation,
      {
        commanditaireVaeCollectiveId,
        cohorteVaeCollectiveId,
        categorieCohorteVaeCollectiveId,
      },
      {
        fetchOptions: {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      },
    ),
  );

  revalidatePath(
    `/commanditaires/${commanditaireVaeCollectiveId}/cohortes/${cohorteVaeCollectiveId}/categories`,
  );
};
