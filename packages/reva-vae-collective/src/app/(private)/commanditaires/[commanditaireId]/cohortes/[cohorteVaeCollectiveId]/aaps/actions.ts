"use server";

import { redirect } from "next/navigation";

import { getAccessTokenFromCookie } from "@/helpers/auth/get-access-token-from-cookie/getAccessTokenFromCookie";
import { throwUrqlErrors } from "@/helpers/graphql/throw-urql-errors/throwUrqlErrors";
import { getUrqlClient } from "@/helpers/graphql/urql-client/urqlClient";

import { graphql } from "@/graphql/generated";

const getCohorteByIdQuery = graphql(`
  query getCohorteByIdForSearchAAPPage(
    $commanditaireVaeCollectiveId: ID!
    $cohorteVaeCollectiveId: ID!
  ) {
    vaeCollective_getCohorteVaeCollectiveById(
      commanditaireVaeCollectiveId: $commanditaireVaeCollectiveId
      cohorteVaeCollectiveId: $cohorteVaeCollectiveId
    ) {
      id
      nom
      certificationCohorteVaeCollectives {
        certification {
          id
        }
      }
    }
  }
`);

const searchOrganismQuery = graphql(`
  query searchOrganismsForSearchAAPPage(
    $certificationIds: [ID!]
    $searchText: String
    $offset: Int
    $limit: Int
  ) {
    organism_searchOrganisms(
      certificationIds: $certificationIds
      searchText: $searchText
      offset: $offset
      limit: $limit
      disponiblePourVaeCollective: true
    ) {
      info {
        totalRows
        totalPages
        currentPage
      }
      rows {
        id
        label
        nomPublic
        isMaisonMereMCFCompatible
        modaliteAccompagnement
        conformeNormesAccessibilite
        adresseNumeroEtNomDeRue
        adresseInformationsComplementaires
        adresseVille
        adresseCodePostal
      }
    }
  }
`);

export const searchOrganismsAndGetCohorteInfo = async ({
  commanditaireVaeCollectiveId,
  cohorteVaeCollectiveId,
  searchText,
  offset,
  limit,
}: {
  commanditaireVaeCollectiveId: string;
  cohorteVaeCollectiveId: string;
  searchText?: string;
  offset?: number;
  limit?: number;
}) => {
  const accessToken = await getAccessTokenFromCookie();

  const getCohorteByIdResult = throwUrqlErrors(
    await getUrqlClient(accessToken).query(getCohorteByIdQuery, {
      commanditaireVaeCollectiveId,
      cohorteVaeCollectiveId,
    }),
  );

  if (!getCohorteByIdResult?.data?.vaeCollective_getCohorteVaeCollectiveById) {
    throw new Error("Cohorte non trouvée");
  }

  const certificationIds =
    getCohorteByIdResult.data?.vaeCollective_getCohorteVaeCollectiveById?.certificationCohorteVaeCollectives.map(
      (certificationCohorte) => certificationCohorte.certification.id,
    );

  if (!certificationIds) {
    throw new Error("Certification non trouvée");
  }

  const searchOrganismsResult = throwUrqlErrors(
    await getUrqlClient(accessToken).query(searchOrganismQuery, {
      certificationIds,
      searchText,
      offset,
      limit,
    }),
  );

  if (!searchOrganismsResult.data?.organism_searchOrganisms) {
    throw new Error("Organismes non trouvées");
  }

  return {
    cohorte:
      getCohorteByIdResult.data.vaeCollective_getCohorteVaeCollectiveById,
    organisms: searchOrganismsResult.data.organism_searchOrganisms,
  };
};

const updateCohorteVAECollectiveOrganismQuery = graphql(`
  mutation updateCohorteVAECollectiveOrganism(
    $commanditaireVaeCollectiveId: ID!
    $cohorteVaeCollectiveId: ID!
    $organismId: ID!
  ) {
    vaeCollective_updateCohorteVAECollectiveOrganism(
      commanditaireVaeCollectiveId: $commanditaireVaeCollectiveId
      cohorteVaeCollectiveId: $cohorteVaeCollectiveId
      organismId: $organismId
    ) {
      id
    }
  }
`);

export async function updateCohorteVAECollectiveOrganism({
  commanditaireVaeCollectiveId,
  cohorteVaeCollectiveId,
  organismId,
}: {
  commanditaireVaeCollectiveId: string;
  cohorteVaeCollectiveId: string;
  organismId: string;
}) {
  const accessToken = await getAccessTokenFromCookie();

  throwUrqlErrors(
    await getUrqlClient(accessToken).mutation(
      updateCohorteVAECollectiveOrganismQuery,
      {
        commanditaireVaeCollectiveId,
        cohorteVaeCollectiveId,
        organismId,
      },
    ),
  );

  redirect(
    `/commanditaires/${commanditaireVaeCollectiveId}/cohortes/${cohorteVaeCollectiveId}`,
  );
}
