import { subDays, subYears } from "date-fns";

import { logger } from "@/modules/shared/logger/logger";
import { prismaClient } from "@/prisma/client";

import {
  CANDIDATE_INACTIVITY_PERIOD_IN_YEARS,
  getCurrentInactivityCycleDeletionWarnings,
  inactiveCandidateSinceWhereClause,
} from "../utils/inactiveCandidates";

import { deleteCandidate } from "./deleteCandidate";

/**
 * Deletes the accounts (Keycloak and database) of candidates inactive for
 * CANDIDATE_INACTIVITY_PERIOD_IN_YEARS years who have no candidacy left,
 * once their 24h deletion warning email was sent at least 24h ago during the current inactivity cycle.
 * Each deletion is isolated: a failure is logged and does not stop the others.
 */
export const deleteInactiveEmptyCandidates = async () => {
  const now = new Date();
  const oneDayAgo = subDays(now, 1);

  const inactiveEmptyCandidates = await prismaClient.candidate.findMany({
    where: {
      ...inactiveCandidateSinceWhereClause(
        subYears(now, CANDIDATE_INACTIVITY_PERIOD_IN_YEARS),
      ),
      candidacies: { none: {} },
      deletionWarnings: {
        some: { timeBeforeDeletion: "ONE_DAY", sentAt: { lte: oneDayAgo } },
      },
    },
    select: {
      id: true,
      keycloakId: true,
      createdAt: true,
      lastLoginViaPasswordAt: true,
      lastLoginViaMagicLinkAt: true,
      lastLoginViaFranceConnectAt: true,
      deletionWarnings: { where: { timeBeforeDeletion: "ONE_DAY" } },
    },
  });

  const deletableCandidates = inactiveEmptyCandidates.filter((candidate) =>
    getCurrentInactivityCycleDeletionWarnings(candidate).some(
      (warning) => warning.sentAt <= oneDayAgo,
    ),
  );

  const deletedCandidateIds: string[] = [];
  const failedCandidateIds: string[] = [];

  for (const candidate of deletableCandidates) {
    try {
      await deleteCandidate(candidate);
      deletedCandidateIds.push(candidate.id);
    } catch (error) {
      failedCandidateIds.push(candidate.id);
      logger.error(
        { err: error, candidateId: candidate.id },
        "Échec de la suppression du compte d'un candidat inactif sans candidature",
      );
    }
  }

  logger.info(
    {
      deletedCandidatesCount: deletedCandidateIds.length,
      failedCandidatesCount: failedCandidateIds.length,
      deletedCandidateIds,
    },
    "Suppression des comptes des candidats inactifs sans candidature terminée",
  );

  return { deletedCandidateIds, failedCandidateIds };
};
