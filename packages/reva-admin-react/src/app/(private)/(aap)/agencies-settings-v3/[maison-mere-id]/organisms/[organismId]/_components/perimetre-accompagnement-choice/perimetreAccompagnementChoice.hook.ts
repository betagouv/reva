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
      formacodesAndDegrees(limit: 1) {
        info {
          totalRows
        }
      }
      paginatedCertifications(limit: 1) {
        info {
          totalRows
        }
      }
    }
    searchCertificationsForCandidate(limit: 1) {
      info {
        totalRows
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
    hasFormacodesAndDegrees:
      (organism?.formacodesAndDegrees.info.totalRows ?? 0) > 0,
    organismCertificationsCount:
      organism?.paginatedCertifications.info.totalRows ?? 0,
    franceVaeCertificationsCount:
      data?.searchCertificationsForCandidate.info.totalRows ?? 0,
  };
};
