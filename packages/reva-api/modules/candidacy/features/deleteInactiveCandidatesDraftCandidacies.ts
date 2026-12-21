import { subDays, subYears } from "date-fns";

import {
  CANDIDATE_INACTIVITY_PERIOD_IN_YEARS,
  getCurrentInactivityCycleDeletionWarnings,
  inactiveCandidateSinceWhereClause,
} from "@/modules/candidate/utils/inactiveCandidates";
import { logger } from "@/modules/shared/logger/logger";
import { prismaClient } from "@/prisma/client";

import { draftCandidacyWhereClause } from "../utils/draftCandidacy";

import { deleteCandidacies } from "./deleteCandidacies";

const DELETION_CHUNK_SIZE = 500;

const chunk = <T>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );

/**
 * Hard deletes the draft candidacies of candidates inactive for CANDIDATE_INACTIVITY_PERIOD_IN_YEARS years.
 * When all the candidacies of a candidate are drafts, its whole account is to be deleted:
 * its drafts are only deleted once its 24h deletion warning email was sent at least 24h ago
 * during the current inactivity cycle.
 * Deletion runs by chunks: a failing chunk is logged and does not stop the others.
 */
export const deleteInactiveCandidatesDraftCandidacies = async () => {
  const now = new Date();
  const oneDayAgo = subDays(now, 1);

  const draftCandidacies = await prismaClient.candidacy.findMany({
    where: {
      ...draftCandidacyWhereClause,
      candidate: inactiveCandidateSinceWhereClause(
        subYears(now, CANDIDATE_INACTIVITY_PERIOD_IN_YEARS),
      ),
    },
    select: {
      id: true,
      candidate: {
        select: {
          createdAt: true,
          lastLoginViaPasswordAt: true,
          lastLoginViaMagicLinkAt: true,
          lastLoginViaFranceConnectAt: true,
          deletionWarnings: { where: { timeBeforeDeletion: "ONE_DAY" } },
          candidacies: {
            where: { NOT: draftCandidacyWhereClause },
            select: { id: true },
            take: 1,
          },
        },
      },
    },
  });

  const deletableDraftCandidacies = draftCandidacies.filter(
    ({ candidate }) =>
      // The candidate keeps its account: it is not warned
      candidate.candidacies.length > 0 ||
      getCurrentInactivityCycleDeletionWarnings(candidate).some(
        (warning) => warning.sentAt <= oneDayAgo,
      ),
  );

  const deletedCandidacyIds: string[] = [];
  const failedCandidacyIds: string[] = [];

  for (const candidacyIds of chunk(
    deletableDraftCandidacies.map((candidacy) => candidacy.id),
    DELETION_CHUNK_SIZE,
  )) {
    try {
      await deleteCandidacies({ candidacyIds });
      deletedCandidacyIds.push(...candidacyIds);
    } catch (error) {
      failedCandidacyIds.push(...candidacyIds);
      logger.error(
        { err: error, candidacyIds },
        "Échec de la suppression d'un lot de candidatures en brouillon de candidats inactifs",
      );
    }
  }

  logger.info(
    {
      notYetWarnedCandidatesDraftCandidaciesCount:
        draftCandidacies.length - deletableDraftCandidacies.length,
      deletedCandidaciesCount: deletedCandidacyIds.length,
      failedCandidaciesCount: failedCandidacyIds.length,
      deletedCandidacyIds,
    },
    "Suppression des candidatures en brouillon des candidats inactifs terminée",
  );

  return { deletedCandidacyIds, failedCandidacyIds };
};
