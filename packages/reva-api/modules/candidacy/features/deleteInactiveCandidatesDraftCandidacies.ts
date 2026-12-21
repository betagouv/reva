import { subYears } from "date-fns";

import {
  CANDIDATE_INACTIVITY_PERIOD_IN_YEARS,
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
 * Deletion runs by chunks: a failing chunk is logged and does not stop the others.
 */
export const deleteInactiveCandidatesDraftCandidacies = async () => {
  const inactivityThreshold = subYears(
    new Date(),
    CANDIDATE_INACTIVITY_PERIOD_IN_YEARS,
  );

  const draftCandidacies = await prismaClient.candidacy.findMany({
    where: {
      ...draftCandidacyWhereClause,
      candidate: inactiveCandidateSinceWhereClause(inactivityThreshold),
    },
    select: { id: true },
  });

  const deletedCandidacyIds: string[] = [];
  const failedCandidacyIds: string[] = [];

  for (const candidacyIds of chunk(
    draftCandidacies.map((candidacy) => candidacy.id),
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
      deletedCandidaciesCount: deletedCandidacyIds.length,
      failedCandidaciesCount: failedCandidacyIds.length,
      deletedCandidacyIds,
    },
    "Suppression des candidatures en brouillon des candidats inactifs terminée",
  );

  return { deletedCandidacyIds, failedCandidacyIds };
};
