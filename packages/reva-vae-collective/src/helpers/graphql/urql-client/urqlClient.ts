import { createClient, fetchExchange } from "@urql/core";
import { cache } from "react";

const url =
  (process.env.GRAPHQL_API_URL as string) ||
  "http://localhost:8080/api/graphql";

// A client must never be shared between users: urql deduplicates in-flight
// operations by query and variables only, ignoring headers, so a shared client
// can hand one user's response to another. React's cache() scopes the client
// to the current server request.
export const getUrqlClient = cache((accessToken?: string) =>
  createClient({
    url,
    exchanges: [fetchExchange],
    fetchOptions: accessToken
      ? { headers: { Authorization: `Bearer ${accessToken}` } }
      : undefined,
  }),
);
