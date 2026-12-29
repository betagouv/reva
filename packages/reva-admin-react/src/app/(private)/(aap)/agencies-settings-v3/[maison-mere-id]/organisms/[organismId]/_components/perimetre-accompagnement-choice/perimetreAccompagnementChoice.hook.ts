import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useGraphQlClient } from "@/components/graphql/graphql-client/GraphqlClient";

import { graphql } from "@/graphql/generated";

const perimetreAccompagnementChoiceQuery = graphql(`
  query getOrganismForPerimetreAccompagnementChoice($organismId: ID!) {
    organism_getOrganism(id: $organismId) {
      id
      label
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

const selectAllFormacodesAndDegreesForOrganismMutation = graphql(`
  mutation selectAllFormacodesAndDegreesForOrganismForPerimetreAccompagnementChoice(
    $organismId: ID!
  ) {
    organism_selectAllFormacodesAndDegreesForOrganism(
      data: { organismId: $organismId }
    ) {
      id
    }
  }
`);

const updateFormacodesAndDegreesForOrganismMutation = graphql(`
  mutation updateFormacodesAndDegreesForOrganismForPerimetreAccompagnementChoice(
    $organismId: ID!
    $formacodesAndDegrees: [FormacodeAndDegreeInput!]!
  ) {
    organism_updateFormacodesAndDegreesForOrganism(
      data: {
        organismId: $organismId
        formacodesAndDegrees: $formacodesAndDegrees
      }
    ) {
      id
    }
  }
`);

export const usePerimetreAccompagnementChoice = ({
  organismId,
}: {
  organismId: string;
}) => {
  const { graphqlClient } = useGraphQlClient();
  const queryClient = useQueryClient();

  const { data, status } = useQuery({
    queryKey: [organismId, "organism", "perimetre-accompagnement-choice"],
    queryFn: () =>
      graphqlClient.request(perimetreAccompagnementChoiceQuery, {
        organismId,
      }),
    enabled: !!organismId,
  });

  const { mutateAsync: selectAllFormacodesAndDegreesForOrganism } = useMutation(
    {
      mutationFn: () =>
        graphqlClient.request(
          selectAllFormacodesAndDegreesForOrganismMutation,
          { organismId },
        ),
      onSuccess: () =>
        queryClient.invalidateQueries({ queryKey: [organismId] }),
    },
  );

  const { mutateAsync: resetFormacodesAndDegreesForOrganism } = useMutation({
    mutationFn: () =>
      graphqlClient.request(updateFormacodesAndDegreesForOrganismMutation, {
        organismId,
        formacodesAndDegrees: [],
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [organismId] }),
  });

  const organism = data?.organism_getOrganism;

  const canManageBranches =
    organism?.typology === "expertBranche" ||
    organism?.typology === "expertBrancheEtFiliere";

  return {
    status,
    organismLabel: organism?.label ?? "",
    canManageBranches,
    conventionCollectives: organism?.conventionCollectives ?? [],
    hasFormacodesAndDegrees:
      (organism?.formacodesAndDegrees.info.totalRows ?? 0) > 0,
    organismCertificationsCount:
      organism?.paginatedCertifications.info.totalRows ?? 0,
    franceVaeCertificationsCount:
      data?.searchCertificationsForCandidate.info.totalRows ?? 0,
    selectAllFormacodesAndDegreesForOrganism,
    resetFormacodesAndDegreesForOrganism,
  };
};
