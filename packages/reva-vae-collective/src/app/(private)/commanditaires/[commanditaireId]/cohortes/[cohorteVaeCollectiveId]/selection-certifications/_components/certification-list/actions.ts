"use server";

import { revalidatePath } from "next/cache";

import { getAccessTokenFromCookie } from "@/helpers/auth/get-access-token-from-cookie/getAccessTokenFromCookie";
import { throwUrqlErrors } from "@/helpers/graphql/throw-urql-errors/throwUrqlErrors";
import { getUrqlClient } from "@/helpers/graphql/urql-client/urqlClient";

import { graphql } from "@/graphql/generated";

const updateCertificationsMutation = graphql(`
  mutation updateCertifications(
    $commanditaireVaeCollectiveId: ID!
    $cohorteVaeCollectiveId: ID!
    $certificationIds: [ID!]!
  ) {
    vaeCollective_updateCohorteVAECollectiveCertification(
      commanditaireVaeCollectiveId: $commanditaireVaeCollectiveId
      cohorteVaeCollectiveId: $cohorteVaeCollectiveId
      certificationIds: $certificationIds
    ) {
      id
    }
  }
`);

export const updateCertifications = async ({
  commanditaireVaeCollectiveId,
  cohorteVaeCollectiveId,
  certificationIds,
}: {
  commanditaireVaeCollectiveId: string;
  cohorteVaeCollectiveId: string;
  certificationIds: string[];
}) => {
  const accessToken = await getAccessTokenFromCookie();

  throwUrqlErrors(
    await getUrqlClient(accessToken).mutation(updateCertificationsMutation, {
      commanditaireVaeCollectiveId,
      cohorteVaeCollectiveId,
      certificationIds,
    }),
  );

  revalidatePath("./");
};

const isOrganismAttachedToCertificationsQuery = graphql(`
  query isOrganismAttachedToCertifications(
    $organismId: ID!
    $certificationIds: [ID!]!
  ) {
    organism_isOrganismAttachedToCertifications(
      organismId: $organismId
      certificationIds: $certificationIds
    )
  }
`);

export const isOrganismAttachedToCertifications = async ({
  organismId,
  certificationIds,
}: {
  organismId: string;
  certificationIds: string[];
}) => {
  const accessToken = await getAccessTokenFromCookie();
  const result = await getUrqlClient(accessToken).query(
    isOrganismAttachedToCertificationsQuery,
    {
      organismId,
      certificationIds,
    },
  );
  return result.data?.organism_isOrganismAttachedToCertifications;
};
