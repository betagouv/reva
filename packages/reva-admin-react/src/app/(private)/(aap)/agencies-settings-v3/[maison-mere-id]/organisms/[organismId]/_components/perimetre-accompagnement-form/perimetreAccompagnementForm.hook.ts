import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { useAuth } from "@/components/auth/auth";
import { useGraphQlClient } from "@/components/graphql/graphql-client/GraphqlClient";

import { graphql } from "@/graphql/generated";
import { CertificationsFiltersInput } from "@/graphql/generated/graphql";

const perimetreAccompagnementQuery = graphql(`
  query getOrganismForPerimetreAccompagnementForm($organismId: ID!) {
    organism_getOrganism(id: $organismId) {
      id
      typology
      managedDegrees {
        degree {
          id
        }
      }
      formacodes {
        code
        label
        type
        parentCode
        countOfChildren
      }
      conventionCollectives {
        id
        label
      }
    }
    getDegrees {
      id
      level
    }
    getFormacodesOfVisibleNonCcnCertifications {
      id
      type
      code
      label
      parentCode
    }
    getConventionCollectives {
      id
      label
    }
  }
`);

const updateOrganismDegreesAndFormacodesMutation = graphql(`
  mutation organism_createOrUpdateOrganismOnFormacodes(
    $data: UpdateOrganismDegreesAndFormacodesInput!
  ) {
    organism_updateOrganismDegreesAndFormacodes(data: $data) {
      id
    }
  }
`);

export const usePerimetreAccompagnementForm = ({
  organismId,
}: {
  organismId: string;
}) => {
  const { graphqlClient } = useGraphQlClient();
  const { isAdmin } = useAuth();

  const {
    data: organismAndReferentialResponse,
    status: organismAndReferentialStatus,
  } = useQuery({
    queryKey: [organismId, "organism", "referential"],
    queryFn: () =>
      graphqlClient.request(perimetreAccompagnementQuery, { organismId }),
  });

  const degrees = organismAndReferentialResponse?.getDegrees || [];
  const conventionCollectives =
    organismAndReferentialResponse?.getConventionCollectives || [];
  const formacodes =
    organismAndReferentialResponse?.getFormacodesOfVisibleNonCcnCertifications ||
    [];

  const organism = organismAndReferentialResponse?.organism_getOrganism;

  const organismManagedDegrees = useMemo(
    () => (organism?.managedDegrees || []).map((ndg) => ndg?.degree),
    [organism?.managedDegrees],
  );

  const organismFormacodes = organism?.formacodes || [];
  const organismConventionCollectives = organism?.conventionCollectives || [];
  const organismTypology = organism?.typology;

  const updateOrganismDegreesAndFormacodes = useMutation({
    mutationFn: ({
      organismId,
      degreeIds,
      formacodeIds,
      conventionCollectiveIds,
    }: {
      organismId: string;
      degreeIds: string[];
      formacodeIds: string[];
      conventionCollectiveIds: string[];
    }) =>
      graphqlClient.request(updateOrganismDegreesAndFormacodesMutation, {
        data: {
          organismId,
          degreeIds,
          formacodeIds,
          conventionCollectiveIds,
        },
      }),
  });

  return {
    degrees,
    formacodes,
    conventionCollectives,
    organismManagedDegrees,
    organismFormacodes,
    organismConventionCollectives,
    organismTypology,
    organismAndReferentialStatus,
    updateOrganismDegreesAndFormacodes,
    isAdmin,
  };
};

const getActiveCertificationsQuery = graphql(`
  query getActiveCertifications($filters: CertificationsFiltersInput) {
    getCertifications(active: true, filters: $filters) {
      id
      codeRncp
      label
      level
    }
  }
`);

export const useActiveCertifications = (
  filters?: CertificationsFiltersInput,
) => {
  const { graphqlClient } = useGraphQlClient();

  const { data } = useQuery({
    queryKey: [filters],
    queryFn: () =>
      graphqlClient.request(getActiveCertificationsQuery, { filters }),
  });

  return { certifications: data?.getCertifications };
};
