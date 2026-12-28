import { useQuery } from "@tanstack/react-query";

import { useGraphQlClient } from "@/components/graphql/graphql-client/GraphqlClient";

import { graphql } from "@/graphql/generated";

const perimetreAccompagnementChoiceQuery = graphql(`
  query getOrganismForPerimetreAccompagnementChoice($organismId: ID!) {
    organism_getOrganism(id: $organismId) {
      id
      typology
      conventionCollectives {
        id
        label
      }
    }
  }
`);

export const usePerimetreAccompagnementChoice = ({
  organismId,
}: {
  organismId: string;
}) => {
  const { graphqlClient } = useGraphQlClient();

  const { data, status } = useQuery({
    queryKey: [organismId, "organism", "perimetre-accompagnement-choice"],
    queryFn: () =>
      graphqlClient.request(perimetreAccompagnementChoiceQuery, {
        organismId,
      }),
    enabled: !!organismId,
  });

  const organism = data?.organism_getOrganism;

  const canManageBranches =
    organism?.typology === "expertBranche" ||
    organism?.typology === "expertBrancheEtFiliere";

  return {
    status,
    canManageBranches,
    conventionCollectives: organism?.conventionCollectives ?? [],
  };
};
