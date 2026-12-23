import { subYears } from "date-fns";

import {
  CANDIDATE_INACTIVITY_PERIOD_IN_YEARS,
  inactiveCandidateSinceWhereClause,
} from "@/modules/candidate/utils/inactiveCandidates";
import { logger } from "@/modules/shared/logger/logger";
import { prismaClient } from "@/prisma/client";

import {
  anonymizableCandidacyWhereClause,
  isAnonymizableCandidacy,
} from "../utils/anonymizableCandidacy";

import { anonymizeCandidacies } from "./anonymizeCandidacies";

const DEFAULT_MAX_CANDIDACIES_PER_RUN = 500;

/**
 * Anonymizes the candidacies of candidates inactive for CANDIDATE_INACTIVITY_PERIOD_IN_YEARS years
 * that never went further than a feasibility file sent to the certifier, incomplete or not admissible
 * (see ANONYMIZABLE_CANDIDACY_STATUSES), archived ones included.
 * The candidate's other candidacies and its account are not modified.
 * At most maxCandidaciesPerRun candidacies (the oldest first) are processed;
 * the remaining ones are anonymized on the next runs.
 */
export const anonymizeInactiveCandidatesCandidacies = async ({
  maxCandidaciesPerRun = DEFAULT_MAX_CANDIDACIES_PER_RUN,
}: { maxCandidaciesPerRun?: number } = {}) => {
  const now = new Date();

  const candidacies = await prismaClient.candidacy.findMany({
    where: {
      ...anonymizableCandidacyWhereClause,
      candidate: inactiveCandidateSinceWhereClause(
        subYears(now, CANDIDATE_INACTIVITY_PERIOD_IN_YEARS),
      ),
    },
    select: {
      id: true,
      status: true,
      candidacyStatuses: { select: { status: true, createdAt: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  const candidaciesToAnonymize = candidacies
    .filter(isAnonymizableCandidacy)
    .slice(0, maxCandidaciesPerRun);

  const result = await anonymizeCandidacies({
    candidacyIds: candidaciesToAnonymize.map((candidacy) => candidacy.id),
  });

  logger.info(
    {
      candidaciesToAnonymizeCount: candidaciesToAnonymize.length,
      anonymizedCandidaciesCount: result.anonymizedCandidacyIds.length,
      failedCandidaciesCount: result.failedCandidacies.length,
    },
    "Anonymisation des candidatures des candidats inactifs terminée",
  );

  return result;
};
