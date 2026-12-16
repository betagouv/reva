"use server";

import { redirect } from "next/navigation";

import { getAccessTokenFromCookie } from "@/helpers/auth/get-access-token-from-cookie/getAccessTokenFromCookie";
import { throwUrqlErrors } from "@/helpers/graphql/throw-urql-errors/throwUrqlErrors";
import { getUrqlClient } from "@/helpers/graphql/urql-client/urqlClient";

import { graphql } from "@/graphql/generated";

const updateCertificationMutation = graphql(`
  mutation updateCertificationMutation(
    $commanditaireVaeCollectiveId: ID!
    $cohorteVaeCollectiveId: ID!
    $certificationId: ID!
  ) {
    vaeCollective_updateCohorteVAECollectiveCertification(
      commanditaireVaeCollectiveId: $commanditaireVaeCollectiveId
      cohorteVaeCollectiveId: $cohorteVaeCollectiveId
      certificationIds: [$certificationId]
    ) {
      id
    }
  }
`);

export const updateCertification = async ({
  commanditaireVaeCollectiveId,
  cohorteVaeCollectiveId,
  certificationId,
}: {
  commanditaireVaeCollectiveId: string;
  cohorteVaeCollectiveId: string;
  certificationId: string;
}) => {
  const accessToken = await getAccessTokenFromCookie();

  throwUrqlErrors(
    await getUrqlClient(accessToken).mutation(updateCertificationMutation, {
      commanditaireVaeCollectiveId,
      cohorteVaeCollectiveId,
      certificationId,
    }),
  );

  redirect(
    `/commanditaires/${commanditaireVaeCollectiveId}/cohortes/${cohorteVaeCollectiveId}`,
  );
};
