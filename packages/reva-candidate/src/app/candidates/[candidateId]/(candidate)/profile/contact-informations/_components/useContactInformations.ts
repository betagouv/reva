import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";

import { useGraphQlClient } from "@/components/graphql/graphql-client/GraphqlClient";

import { graphql } from "@/graphql/generated";
import { CandidateUpdateInformationBySelfInput } from "@/graphql/generated/graphql";

const getCandidateByIdForContactInformationsPage = graphql(`
  query getCandidateByIdForContactInformationsPage($candidateId: ID!) {
    candidate_getCandidateById(id: $candidateId) {
      id
      firstname
      lastname
      givenName
      firstname2
      firstname3
      middleNames
      gender
      birthCity
      birthdate
      birthDepartment {
        id
      }
      country {
        id
      }
      residenceCountry {
        id
      }
      nationality
      street
      city
      zip
      phone
      email
      addressComplement
      franceConnectLinked
    }
  }
`);

const getCountries = graphql(`
  query getCountries {
    getCountries {
      id
      label
      isoCode
    }
  }
`);

const getDepartments = graphql(`
  query getDepartments {
    getDepartments {
      id
      label
      code
    }
  }
`);

export const useContactInformations = () => {
  const { graphqlClient } = useGraphQlClient();

  const { candidateId } = useParams<{
    candidateId: string;
  }>();

  const { data: getCandidateData } = useQuery({
    queryKey: [
      "candidate",
      "getCandidateByIdForContactInformationsPage",
      candidateId,
    ],
    queryFn: () =>
      graphqlClient.request(getCandidateByIdForContactInformationsPage, {
        candidateId,
      }),
  });

  const { data: getCountriesData } = useQuery({
    queryKey: ["getCountries"],
    queryFn: () => graphqlClient.request(getCountries),
  });

  const { data: getDepartmentsData } = useQuery({
    queryKey: ["getDepartments"],
    queryFn: () => graphqlClient.request(getDepartments),
  });

  const candidate = getCandidateData?.candidate_getCandidateById;
  const countries = getCountriesData?.getCountries;
  const departments = getDepartmentsData?.getDepartments;

  const candidacyAlreadySubmitted = false; //candidacy?.status !== "PROJET";

  return {
    candidate,
    countries,
    departments,
    candidacyAlreadySubmitted,
  };
};

const updateContactInformationsMutation = graphql(`
  mutation updateCandidateInformationMutation(
    $candidateId: String!
    $candidateInformation: CandidateUpdateInformationBySelfInput!
  ) {
    candidate_updateCandidateInformationBySelf(
      candidateId: $candidateId
      candidateInformation: $candidateInformation
    ) {
      id
    }
  }
`);

export const useUpdateContactInformations = ({
  candidateId,
}: {
  candidateId: string;
}) => {
  const { graphqlClient } = useGraphQlClient();
  const queryClient = useQueryClient();

  const {
    mutateAsync: updateContactInformationsMutate,
    isPending: updateContactInformationsIsPending,
  } = useMutation({
    mutationKey: ["updateCandidateInformation"],
    mutationFn: ({
      candidateInformation,
    }: {
      candidateInformation: CandidateUpdateInformationBySelfInput;
    }) =>
      graphqlClient.request(updateContactInformationsMutation, {
        candidateId,
        candidateInformation,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        predicate: (query) =>
          query.queryKey.includes("updateCandidateInformation") ||
          query.queryKey.includes("candidate") ||
          query.queryKey.includes("candidacy"),
      });
    },
  });

  return {
    updateContactInformationsMutate,
    updateContactInformationsIsPending,
  };
};

type ProfileHookReturnType = ReturnType<typeof useContactInformations>;
export type CandidateUseProfile = ProfileHookReturnType["candidate"];
export type Countries = ProfileHookReturnType["countries"];
export type Departments = ProfileHookReturnType["departments"];
