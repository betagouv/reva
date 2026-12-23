import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";

import { useGraphQlClient } from "@/components/graphql/graphql-client/GraphqlClient";

import { graphql } from "@/graphql/generated";

const GET_CANDIDACY_BY_ID_FOR_SELECTED_ORGANISM_PAGE = graphql(`
  query getCandidacyByIdForSelectedOrganismPage($candidacyId: ID!) {
    getCandidacyById(id: $candidacyId) {
      id
      organism {
        id
        label
        contactAdministrativeEmail
        contactAdministrativePhone
        modaliteAccompagnement
        website
        distanceKm
        isMaisonMereMCFCompatible
        nomPublic
        telephone
        siteInternet
        emailContact
        adresseNumeroEtNomDeRue
        adresseInformationsComplementaires
        adresseCodePostal
        adresseVille
        conformeNormesAccessibilite
        fermePourAbsenceOuConges
      }
    }
  }
`);

const UNSELECT_ORGANISM_FOR_CANDIDACY = graphql(`
  mutation candidacy_unselectOrganism($candidacyId: UUID!) {
    candidacy_unselectOrganism(candidacyId: $candidacyId) {
      id
    }
  }
`);

export const useSelectedOrganism = () => {
  const { graphqlClient } = useGraphQlClient();
  const queryClient = useQueryClient();

  const { candidacyId } = useParams<{
    candidacyId: string;
  }>();

  const { data } = useQuery({
    queryKey: [
      "candidacy",
      "getCandidacyByIdForSelectedOrganismPage",
      candidacyId,
    ],
    queryFn: () =>
      graphqlClient.request(GET_CANDIDACY_BY_ID_FOR_SELECTED_ORGANISM_PAGE, {
        candidacyId,
      }),
  });

  const unselectOrganism = useMutation({
    mutationKey: ["candidacy_unselectOrganism"],
    mutationFn: () =>
      graphqlClient.request(UNSELECT_ORGANISM_FOR_CANDIDACY, {
        candidacyId,
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: ["candidacy"],
        refetchType: "none",
      }),
  });

  return {
    organism: data?.getCandidacyById?.organism,
    unselectOrganism,
  };
};
