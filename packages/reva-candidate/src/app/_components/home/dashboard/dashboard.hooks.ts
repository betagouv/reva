import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";

import { useGraphQlClient } from "@/components/graphql/graphql-client/GraphqlClient";

import { graphql } from "@/graphql/generated";

const GET_CANDIDACY_BY_ID_FOR_DASHBOARD = graphql(`
  query getCandidacyByIdForDashboard($candidacyId: ID!) {
    getCandidacyById(id: $candidacyId) {
      id
      feasibilityFormat
      appointments(temporalStatusFilter: UPCOMING, limit: 3, sortBy: DATE_ASC) {
        rows {
          id
          date
          type
        }
      }
      readyForJuryEstimatedAt
      sentAt
      endAccompagnementStatus
      endAccompagnementDate
      activeDossierDeValidation {
        decision
      }
      status
      typeAccompagnement
      firstAppointmentOccuredAt
      candidacyStatuses {
        status
      }
      candidacyDropOut {
        proofReceivedByAdmin
        createdAt
        dropOutConfirmedByCandidate
        dropOutByCandidate
      }
      certification {
        id
        label
        codeRncp
        certificationAuthorityStructure {
          id
          label
        }
      }
      goals {
        id
      }
      experiences {
        id
      }
      organism {
        id
        label
        contactAdministrativeEmail
        contactAdministrativePhone
        nomPublic
        emailContact
        telephone
        adresseNumeroEtNomDeRue
        adresseInformationsComplementaires
        adresseCodePostal
        adresseVille
      }
      feasibilityFileDematAutonomeResourceHidden
      feasibilityFileDematAutonomeFirstOpening
      feasibility {
        feasibilityFileSentAt
        decision
        decisionSentAt
        feasibilityFormat
        dematerializedFeasibilityFile {
          swornStatementFileId
          candidateConfirmationAt
          sentToCandidateAt
          isReadyToBeSentToCertificationAuthority
        }
        certificationAuthority {
          contactEmail
          contactFullName
          contactPhone
          label
        }
      }
      jury {
        isResultTemporary
        dateOfSession
        timeOfSession
        timeSpecified
        result
        juryResultByCompetenceBlocs {
          id
        }
      }
      cohorteVaeCollective {
        id
        nom
        commanditaireVaeCollective {
          raisonSociale
        }
        categories {
          id
          nom
        }
      }
      categorieCohorteVaeCollective {
        id
        nom
      }
      candidate {
        id
        niveauDeFormationLePlusEleve {
          level
        }
        highestDegree {
          level
        }
        highestDegreeLabel
      }
      certificationAuthority {
        contactEmail
        contactFullName
        contactPhone
        label
      }
      certificationAuthorities {
        id
      }
    }
  }
`);

const ARCHIVE_CANDIDACY_BY_ID_MUTATION = graphql(`
  mutation archiveCandidacyById(
    $candidacyId: ID!
    $archivingReason: CandidacyArchivingReason!
    $archivingReasonAdditionalInformation: String
  ) {
    candidacy_archiveById(
      candidacyId: $candidacyId
      archivingReason: $archivingReason
      archivingReasonAdditionalInformation: $archivingReasonAdditionalInformation
    ) {
      id
    }
  }
`);

export const useCandidacyForDashboard = () => {
  const { graphqlClient } = useGraphQlClient();
  const queryClient = useQueryClient();

  const router = useRouter();

  const { candidacyId } = useParams<{
    candidacyId: string;
  }>();

  const archiveCandidacy = useMutation({
    mutationFn: () =>
      graphqlClient.request(ARCHIVE_CANDIDACY_BY_ID_MUTATION, {
        candidacyId,
        archivingReason: "ARCHIVER_PAR_LE_CANDIDAT",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        predicate: (query) =>
          query.queryKey.includes("candidate") ||
          query.queryKey.includes("candidacies-guard"),
      });
      router.push(`../`);
    },
  });

  const { data } = useSuspenseQuery({
    queryKey: ["candidacy", "dashboard", candidacyId],
    queryFn: () =>
      graphqlClient.request(GET_CANDIDACY_BY_ID_FOR_DASHBOARD, {
        candidacyId,
      }),
  });

  const candidacy = data?.getCandidacyById;

  const candidacyStatus = candidacy?.status;

  const candidacyAlreadySubmitted = candidacyStatus !== "PROJET";

  return {
    candidacy,
    candidacyAlreadySubmitted,
    archiveCandidacy,
  };
};

type CandidateForDashboardHookReturnType = ReturnType<
  typeof useCandidacyForDashboard
>;

export type CandidacyUseCandidateForDashboard = NonNullable<
  CandidateForDashboardHookReturnType["candidacy"]
>;
export type JuryUseCandidateForDashboard =
  CandidacyUseCandidateForDashboard["jury"];
export type FeasibilityUseCandidateForDashboard =
  CandidacyUseCandidateForDashboard["feasibility"];
export type ExperiencesUseCandidateForDashboard =
  CandidacyUseCandidateForDashboard["experiences"];
export type OrganismUseCandidateForDashboard =
  CandidacyUseCandidateForDashboard["organism"];
export type DossierDeValidationUseCandidateForDashboard =
  CandidacyUseCandidateForDashboard["activeDossierDeValidation"];
export type CandidacyDropOutUseCandidateForDashboard =
  CandidacyUseCandidateForDashboard["candidacyDropOut"];
