"use server";
import { redirect } from "next/navigation";

import { getAccessTokenFromCookie } from "@/helpers/auth/get-access-token-from-cookie/getAccessTokenFromCookie";
import { throwUrqlErrors } from "@/helpers/graphql/throw-urql-errors/throwUrqlErrors";
import { getUrqlClient } from "@/helpers/graphql/urql-client/urqlClient";

import { graphql } from "@/graphql/generated";

export const redirectCommanditaireVaeCollective = async () => {
  const accessToken = await getAccessTokenFromCookie();

  if (!accessToken) {
    redirect("/login");
  }

  const result = throwUrqlErrors(
    await getUrqlClient(accessToken).query(
      graphql(`
        query getCommanditaireVaeCollectiveAccountForRedirectCommanditaireVaeCollectiveAction {
          account_getAccountForConnectedUser {
            commanditaireVaeCollective {
              id
            }
          }
        }
      `),
      {},
    ),
  );

  if (
    !result.data?.account_getAccountForConnectedUser?.commanditaireVaeCollective
  ) {
    throw new Error("Cohorte non trouvée");
  }

  redirect(
    `/commanditaires/${result.data.account_getAccountForConnectedUser.commanditaireVaeCollective.id}/cohortes`,
  );
};
