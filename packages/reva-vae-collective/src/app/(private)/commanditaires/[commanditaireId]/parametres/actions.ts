"use server";

import { getAccessTokenFromCookie } from "@/helpers/auth/get-access-token-from-cookie/getAccessTokenFromCookie";
import { throwUrqlErrors } from "@/helpers/graphql/throw-urql-errors/throwUrqlErrors";
import { getUrqlClient } from "@/helpers/graphql/urql-client/urqlClient";

import { graphql } from "@/graphql/generated";

const getConnectedUserAccountQuery = graphql(`
  query getConnectedUserAccountForParametresPage {
    account_getAccountForConnectedUser {
      id
      firstname
      lastname
      email
    }
  }
`);

export const getConnectedUserAccount = async () => {
  const accessToken = await getAccessTokenFromCookie();

  const result = throwUrqlErrors(
    await getUrqlClient(accessToken).query(getConnectedUserAccountQuery, {}),
  );

  return result.data?.account_getAccountForConnectedUser;
};
