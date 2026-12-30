import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

import { useGraphQlClient } from "@/components/graphql/graphql-client/GraphqlClient";

import { graphql } from "@/graphql/generated";
import {
  FormacodeAndDegreeInput,
  GetOrganismAndReferentialForSelectionPerimetreAccompagnementQuery,
} from "@/graphql/generated/graphql";

const MINIMUM_DEGREE_LEVEL = 3;
const FORMACODES_AND_DEGREES_LIMIT = 100000;

const organismAndReferentialQuery = graphql(`
  query getOrganismAndReferentialForSelectionPerimetreAccompagnement(
    $organismId: ID!
    $limit: Int!
  ) {
    organism_getOrganism(id: $organismId) {
      id
      formacodesAndDegrees(limit: $limit) {
        rows {
          formacode {
            id
          }
          degree {
            id
          }
        }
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
  }
`);

const updateFormacodesAndDegreesForOrganismMutation = graphql(`
  mutation updateFormacodesAndDegreesForOrganismForSelectionPerimetreAccompagnement(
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

type OrganismAndReferential =
  GetOrganismAndReferentialForSelectionPerimetreAccompagnementQuery;

const pairKey = ({ formacodeId, degreeId }: FormacodeAndDegreeInput) =>
  `${formacodeId}/${degreeId}`;

const buildDomains = ({
  organism_getOrganism,
  getDegrees,
  getFormacodesOfVisibleNonCcnCertifications,
}: OrganismAndReferential) => {
  const savedPairs = new Set(
    organism_getOrganism?.formacodesAndDegrees.rows.map(
      ({ formacode, degree }) =>
        pairKey({ formacodeId: formacode.id, degreeId: degree.id }),
    ),
  );

  const degrees = getDegrees
    .filter(({ level }) => level >= MINIMUM_DEGREE_LEVEL)
    .sort((a, b) => a.level - b.level);

  return getFormacodesOfVisibleNonCcnCertifications
    .filter(({ type }) => type === "DOMAIN")
    .map((domain) => ({
      id: domain.id,
      label: `${domain.code} ${domain.label}`,
      mainDomainCode: domain.parentCode ?? "",
      subDomains: getFormacodesOfVisibleNonCcnCertifications
        .filter(
          ({ type, parentCode }) =>
            type === "SUB_DOMAIN" && parentCode === domain.code,
        )
        .map(({ id: formacodeId, code, label }) => ({
          id: formacodeId,
          label: `${code} ${label}`,
          degrees: degrees.map(({ id: degreeId, level }) => ({
            id: degreeId,
            level,
            checked: savedPairs.has(pairKey({ formacodeId, degreeId })),
          })),
        })),
    }));
};

export const useSelectionPerimetreAccompagnement = ({
  organismId,
}: {
  organismId: string;
}) => {
  const { graphqlClient } = useGraphQlClient();
  const queryClient = useQueryClient();

  const { data: organismAndReferential, status } = useQuery({
    queryKey: [organismId, "organism", "selection-perimetre-accompagnement"],
    queryFn: () =>
      graphqlClient.request(organismAndReferentialQuery, {
        organismId,
        limit: FORMACODES_AND_DEGREES_LIMIT,
      }),
    enabled: !!organismId,
  });

  const mainDomains = useMemo(
    () =>
      organismAndReferential?.getFormacodesOfVisibleNonCcnCertifications.filter(
        ({ type }) => type === "MAIN_DOMAIN",
      ) ?? [],
    [organismAndReferential],
  );

  const domains = useMemo(
    () => (organismAndReferential ? buildDomains(organismAndReferential) : []),
    [organismAndReferential],
  );

  const { mutateAsync: updateFormacodesAndDegreesForOrganism } = useMutation({
    mutationFn: (formacodesAndDegrees: FormacodeAndDegreeInput[]) =>
      graphqlClient.request(updateFormacodesAndDegreesForOrganismMutation, {
        organismId,
        formacodesAndDegrees,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [organismId] }),
  });

  return {
    mainDomains,
    domains,
    status,
    updateFormacodesAndDegreesForOrganism,
  };
};
