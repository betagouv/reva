"use server";

import { getAccessTokenFromCookie } from "@/helpers/auth/get-access-token-from-cookie/getAccessTokenFromCookie";
import { throwUrqlErrors } from "@/helpers/graphql/throw-urql-errors/throwUrqlErrors";
import { getUrqlClient } from "@/helpers/graphql/urql-client/urqlClient";

import { graphql } from "@/graphql/generated";

const RECORDS_PER_PAGE = 10;

const getCohorteByIdQuery = graphql(`
  query getCohorteByIdForSelectionCertificationsPage(
    $commanditaireVaeCollectiveId: ID!
    $cohorteVaeCollectiveId: ID!
  ) {
    vaeCollective_getCohorteVaeCollectiveById(
      commanditaireVaeCollectiveId: $commanditaireVaeCollectiveId
      cohorteVaeCollectiveId: $cohorteVaeCollectiveId
    ) {
      id
      nom
      organismId
      certificationCohorteVaeCollectives {
        id
        certification {
          id
        }
      }
    }
  }
`);

const searchCertificationsForSelectionCertificationsPageQuery = graphql(`
  query searchCertificationsForSelectionCertificationsPage(
    $searchText: String
    $offset: Int
    $limit: Int
    $cohorteVaeCollectiveIdFilter: ID
  ) {
    searchCertificationsForCandidate(
      searchText: $searchText
      offset: $offset
      limit: $limit
      cohorteVaeCollectiveIdFilter: $cohorteVaeCollectiveIdFilter
    ) {
      rows {
        id
        label
        codeRncp
        domains {
          id
          label
          children {
            id
            label
          }
        }
      }
      info {
        totalRows
        totalPages
      }
    }
  }
`);

export const getCohorteById = async (
  commanditaireVaeCollectiveId: string,
  cohorteVaeCollectiveId: string,
) => {
  const accessToken = await getAccessTokenFromCookie();

  const result = throwUrqlErrors(
    await getUrqlClient(accessToken).query(getCohorteByIdQuery, {
      commanditaireVaeCollectiveId,
      cohorteVaeCollectiveId,
    }),
  );

  return result.data?.vaeCollective_getCohorteVaeCollectiveById;
};

export const searchCertificationsForSelectionCertificationsPage = async ({
  searchText,
  currentPage,
  cohorteVaeCollectiveIdFilter,
}: {
  searchText?: string;
  currentPage: number;
  cohorteVaeCollectiveIdFilter?: string;
}) => {
  const accessToken = await getAccessTokenFromCookie();
  const offset = (currentPage - 1) * RECORDS_PER_PAGE;
  const limit = RECORDS_PER_PAGE;

  const result = throwUrqlErrors(
    await getUrqlClient(accessToken).query(
      searchCertificationsForSelectionCertificationsPageQuery,
      { searchText, offset, limit, cohorteVaeCollectiveIdFilter },
    ),
  );

  return result.data?.searchCertificationsForCandidate;
};
