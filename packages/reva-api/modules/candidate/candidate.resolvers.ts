import { CandidateTypology } from "@prisma/client";

import { wrapKeycloakUnavailable } from "@/modules/shared/auth/wrap-keycloak-unavailable";
import { CANDIDATE_NOT_FOUND } from "@/modules/shared/errors/messages";
import {
  isAdmin,
  isAdminOrCandidacyCompanion,
  isAdminOrOwnerOfCandidate,
  isAnyone,
  isOwnerOrCanManageCandidacy,
} from "@/modules/shared/security/presets";
import { withPolicies } from "@/modules/shared/security/withPolicies";
import { prismaClient } from "@/prisma/client";

import { getActiveCandidaciesByCandidateId } from "../candidacy/features/getActiveCandidaciesByCandidateId";
import { getCandidacyConventionCollectiveById } from "../candidacy/features/getCandidacyConventionCollectiveById";
import { getFirstActiveCandidacyByCandidateId } from "../candidacy/features/getFirstActiveCandidacyByCandidateId";
import { buildCandidacyAuditLogUserInfo } from "../candidacy-log/features/logCandidacyAuditEvent";

import {
  CandidateProfileUpdateInput,
  CandidateUpdateBySelfInput,
  CandidateUpdateInput,
} from "./candidate.types";
import { candidateAskForRegistrationWithPassword } from "./features/candidateAskForRegistrationWithPassword";
import { candidateForgotPassword } from "./features/candidateForgotPassword";
import { candidateLoginWithCredentials } from "./features/candidateLoginWithCredentials";
import { candidateLoginWithToken } from "./features/candidateLoginWithToken";
import { candidateResetPassword } from "./features/candidateResetPassword";
import { candidateVerifyOtpChallenge } from "./features/candidateVerifyOtpChallenge";
import { deleteFranceConnectSandboxCandidates } from "./features/deleteFranceConnectSandboxCandidates";
import { getCandidateByCandidacyId } from "./features/getCandidateByCandidacyId";
import { getCandidateById } from "./features/getCandidateById";
import { getCandidateByKeycloakId } from "./features/getCandidateByKeycloakId";
import { getCivilInformationCompletedByCandidateId } from "./features/getCivilInformationCompletedByCandidateId";
import { getContactInformationCompletedByCandidateId } from "./features/getContactInformationCompletedByCandidateId";
import { getFranceConnectSandboxCandidates } from "./features/getFranceConnectSandboxCandidates";
import { getHighestDegreeById } from "./features/getHighestDegreeById";
import { getNiveauDeFormationLePlusEleve } from "./features/getNiveauDeFormationLePlusEleve";
import { getTypologyAndCollectiveAgreementCompletedByCandidateId } from "./features/getTypologyAndCollectiveAgreementCompletedByCandidateId";
import { updateCandidate } from "./features/updateCandidate";
import { updateCandidateContactDetails } from "./features/updateCandidateContactDetails";
import { updateCandidateProfile } from "./features/updateCandidateProfile";
import { updateCandidateTypologyAndCcn } from "./features/updateCandidateTypologyAndCcn";

const unsafeResolvers = {
  Candidate: {
    department: async (parent: { departmentId: string | null }) => {
      if (!parent.departmentId) return null;
      const department = await prismaClient.department.findUnique({
        where: {
          id: parent.departmentId,
        },
      });

      return department;
    },
    country: async (parent: { countryId: string }) => {
      if (!parent.countryId) return null;
      const country = await prismaClient.country.findUnique({
        where: {
          id: parent.countryId,
        },
      });

      return country;
    },
    residenceCountry: async (parent: {
      residenceCountryId?: string | null;
    }) => {
      if (!parent.residenceCountryId) return null;
      return prismaClient.country.findUnique({
        where: {
          id: parent.residenceCountryId,
        },
      });
    },
    birthDepartment: async (parent: { birthDepartmentId: string }) => {
      if (!parent.birthDepartmentId) return null;
      const birthDepartment = await prismaClient.department.findUnique({
        where: {
          id: parent.birthDepartmentId,
        },
      });

      return birthDepartment;
    },
    niveauDeFormationLePlusEleve: async ({
      niveauDeFormationLePlusEleveDegreeId,
    }: {
      niveauDeFormationLePlusEleveDegreeId: string;
    }) =>
      getNiveauDeFormationLePlusEleve({ niveauDeFormationLePlusEleveDegreeId }),
    highestDegree: async ({ highestDegreeId }: { highestDegreeId: string }) =>
      getHighestDegreeById({ highestDegreeId }),
    candidacy: async ({ id: candidateId }: { id: string }) =>
      getFirstActiveCandidacyByCandidateId({ candidateId }),
    candidacies: async ({ id: candidateId }: { id: string }) =>
      getActiveCandidaciesByCandidateId({ candidateId }),
    conventionCollective: ({ ccnId }: { ccnId: string }) =>
      getCandidacyConventionCollectiveById({ ccnId }),
    contactInformationCompleted: async ({ id: candidateId }: { id: string }) =>
      getContactInformationCompletedByCandidateId({ candidateId }),
    civilInformationCompleted: async ({ id: candidateId }: { id: string }) =>
      getCivilInformationCompletedByCandidateId({ candidateId }),
    typologyAndCollectiveAgreementCompleted: async ({
      id: candidateId,
    }: {
      id: string;
    }) =>
      getTypologyAndCollectiveAgreementCompletedByCandidateId({ candidateId }),
  },
  Query: {
    candidate_getCandidateWithCandidacy: async (
      _: unknown,
      _params: unknown,
      context: GraphqlContext,
    ) => {
      const keycloakId = context.auth.userInfo?.sub;
      if (!keycloakId) {
        throw new Error("Utilisateur non authentifié");
      }

      return getCandidateByKeycloakId({
        keycloakId,
      });
    },
    candidate_getCandidateById: async (_: any, params: { id: string }) =>
      getCandidateById({ candidateId: params.id }),
    candidate_getFranceConnectSandboxCandidates: () =>
      getFranceConnectSandboxCandidates(),
  },
  Mutation: {
    candidate_askForRegistrationWithPassword: async (
      _: any,
      params: { email: string },
    ) => candidateAskForRegistrationWithPassword(params),
    candidate_loginWithToken: async (
      _: any,
      params: {
        token: string;
      },
    ) =>
      candidateLoginWithToken({
        ...params,
      }),
    candidate_loginWithCredentials: (
      _: any,
      params: {
        email: string;
        password: string;
      },
    ) =>
      wrapKeycloakUnavailable(() =>
        candidateLoginWithCredentials({ ...params }),
      ),
    candidate_verifyOtpChallenge: (
      _: any,
      params: { challengeToken: string; totp: string },
    ) =>
      wrapKeycloakUnavailable(() =>
        candidateVerifyOtpChallenge({
          challengeToken: params.challengeToken,
          totp: params.totp,
        }),
      ),
    candidate_forgotPassword: async (
      _: any,
      params: {
        email: string;
      },
    ) => {
      await candidateForgotPassword(params.email);

      return true;
    },
    candidate_resetPassword: async (
      _: any,
      params: {
        token: string;
        password: string;
      },
    ) =>
      candidateResetPassword({
        ...params,
      }),
    candidate_updateCandidateInformation: async (
      _: unknown,
      {
        candidacyId,
        candidateInformation,
      }: {
        candidacyId: string;
        candidateInformation: CandidateUpdateInput;
      },
      context: GraphqlContext,
    ) => {
      const candidate = await getCandidateByCandidacyId({ candidacyId });
      if (!candidate) {
        throw new Error(CANDIDATE_NOT_FOUND);
      }
      return updateCandidate({
        params: {
          candidate: { ...candidateInformation, id: candidate.id },
          userKeycloakId: context.auth.userInfo?.sub,
          userEmail: context.auth.userInfo?.email,
          userRoles: context.auth.userInfo?.realm_access?.roles || [],
        },
      });
    },

    candidate_updateCandidateProfile: (
      _: unknown,
      {
        candidacyId,
        candidateProfile,
      }: {
        candidacyId: string;
        candidateProfile: CandidateProfileUpdateInput;
      },
      context: GraphqlContext,
    ) =>
      updateCandidateProfile({
        params: {
          ...candidateProfile,
          candidacyId,
          userKeycloakId: context.auth.userInfo?.sub,
          userEmail: context.auth.userInfo?.email,
          userRoles: context.auth.userInfo?.realm_access?.roles || [],
        },
      }),
    candidate_updateCandidateInformationBySelf: async (
      _: unknown,
      {
        candidateId,
        candidateInformation,
      }: {
        candidateId: string;
        candidateInformation: Partial<CandidateUpdateBySelfInput>;
      },
      context: GraphqlContext,
    ) =>
      updateCandidate({
        params: {
          candidate: { ...candidateInformation, id: candidateId },
          userKeycloakId: context.auth.userInfo?.sub,
          userEmail: context.auth.userInfo?.email,
          userRoles: context.auth.userInfo?.realm_access?.roles || [],
        },
      }),
    candidate_updateCandidateContactDetails: async (
      _: unknown,
      {
        candidacyId,
        candidateId,
        candidateContactDetails,
      }: {
        candidacyId: string;
        candidateId: string;
        candidateContactDetails: {
          phone: string;
          email: string;
        };
      },
      context: GraphqlContext,
    ) =>
      updateCandidateContactDetails({
        candidacyId,
        candidateId,
        ...candidateContactDetails,
        userInfo: buildCandidacyAuditLogUserInfo(context),
      }),
    candidate_updateCandidateTypologyAndCcn: async (
      _: unknown,
      {
        candidateId,
        candidateTypologyAndCcn: { typology, additionalInformation, ccnId },
      }: {
        candidateId: string;
        candidateTypologyAndCcn: {
          typology: CandidateTypology;
          additionalInformation: string;
          ccnId: string;
        };
      },
    ) =>
      updateCandidateTypologyAndCcn({
        candidateId,
        typology,
        additionalInformation,
        ccnId,
      }),
    candidate_deleteFranceConnectSandboxCandidates: (
      _: unknown,
      { emails }: { emails: string[] },
    ) => deleteFranceConnectSandboxCandidates({ emails }),
  },
};

export const candidateResolvers = withPolicies(unsafeResolvers, {
  Candidate: {
    // Champs de profil lus par l'AAP et le certificateur via Candidacy.candidate,
    // dont le parent est déjà protégé par canAccessCandidacy.
    department: isAnyone,
    country: isAnyone,
    residenceCountry: isAnyone,
    birthDepartment: isAnyone,
    niveauDeFormationLePlusEleve: isAnyone,
    highestDegree: isAnyone,
    conventionCollective: isAnyone,
    contactInformationCompleted: isAnyone,
    civilInformationCompleted: isAnyone,
    typologyAndCollectiveAgreementCompleted: isAnyone,
    // Ces deux champs listent les candidatures du candidat, et non la seule
    // candidature sur laquelle l'appelant a été autorisé : même règle que
    // candidate_getCandidateById, qui renvoie les mêmes objets.
    candidacy: isAdminOrOwnerOfCandidate,
    candidacies: isAdminOrOwnerOfCandidate,
  },
  Query: {
    candidate_getCandidateById: isAdminOrOwnerOfCandidate,
    // Résolu à partir du keycloakId de l'appelant, et refusé par le resolver
    // lui-même si l'appelant n'est pas authentifié.
    candidate_getCandidateWithCandidacy: isAnyone,
    candidate_getFranceConnectSandboxCandidates: isAdmin,
  },
  Mutation: {
    // Parcours de connexion / inscription : antérieurs à toute authentification.
    candidate_askForRegistrationWithPassword: isAnyone,
    candidate_loginWithToken: isAnyone,
    candidate_loginWithCredentials: isAnyone,
    candidate_verifyOtpChallenge: isAnyone,
    candidate_forgotPassword: isAnyone,
    candidate_resetPassword: isAnyone,
    candidate_updateCandidateInformation: isAdminOrCandidacyCompanion,
    candidate_updateCandidateProfile: isOwnerOrCanManageCandidacy,
    candidate_updateCandidateInformationBySelf: isAdminOrOwnerOfCandidate,
    candidate_updateCandidateContactDetails: isAdminOrCandidacyCompanion,
    candidate_updateCandidateTypologyAndCcn: isAdminOrOwnerOfCandidate,
    candidate_deleteFranceConnectSandboxCandidates: isAdmin,
  },
});
