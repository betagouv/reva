import { useQuery } from "@tanstack/react-query";

import { useGraphQlClient } from "@/components/graphql/graphql-client/GraphqlClient";

import { graphql } from "@/graphql/generated";

const certificationsQuery = graphql(`
  query getCertificationsForCertificationsTooltip(
    $filters: CertificationsFiltersInput!
  ) {
    getCertifications(active: true, filters: $filters) {
      id
      codeRncp
      label
    }
  }
`);

export const useCertificationsOfFormacodes = ({
  formacodeIds,
  levels,
}: {
  formacodeIds: string[];
  levels: number[];
}) => {
  const { graphqlClient } = useGraphQlClient();

  const { data, status } = useQuery({
    queryKey: ["certifications-tooltip", formacodeIds, levels],
    queryFn: () =>
      graphqlClient.request(certificationsQuery, {
        filters: { domaines: formacodeIds, levels },
      }),
  });

  return { certifications: data?.getCertifications ?? [], status };
};
