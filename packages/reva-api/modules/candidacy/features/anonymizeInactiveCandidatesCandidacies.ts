import { logger } from "@/modules/shared/logger/logger";
import { prismaClient } from "@/prisma/client";

import {
  additionalAnonymizationWhereClause,
  anonymizableCandidacyStatusWhereClause,
  CandidacyAnonymizationCase,
  isAnonymizableCandidacy,
} from "../utils/anonymizableCandidacy";

import { anonymizeCandidacies } from "./anonymizeCandidacies";

const DEFAULT_MAX_CANDIDACIES_PER_RUN = 500;

/**
 * Anonymizes the candidacies of one anonymization case (see CANDIDACY_ANONYMIZATION_CASES).
 * At most maxCandidaciesPerRun candidacies (the oldest first) are processed;
 * the remaining ones are anonymized on the next runs.
 */
const anonymizeInactiveCandidatesCandidaciesOfCase = async (
  anonymizationCase: CandidacyAnonymizationCase,
  { maxCandidaciesPerRun }: { maxCandidaciesPerRun: number },
) => {
  const now = new Date();
  const statusWhereClause = anonymizableCandidacyStatusWhereClause(
    anonymizationCase,
    now,
  );

  const [candidacies, candidaciesAtCaseStatusCount] = await Promise.all([
    prismaClient.candidacy.findMany({
      where: {
        AND: [
          statusWhereClause,
          additionalAnonymizationWhereClause(anonymizationCase, now),
        ],
      },
      select: {
        id: true,
        status: true,
        candidacyStatuses: { select: { status: true, createdAt: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prismaClient.candidacy.count({ where: statusWhereClause }),
  ]);

  const candidaciesToAnonymize = candidacies
    .filter((candidacy) =>
      isAnonymizableCandidacy(anonymizationCase, candidacy),
    )
    .slice(0, maxCandidaciesPerRun);

  const result = await anonymizeCandidacies({
    candidacyIds: candidaciesToAnonymize.map((candidacy) => candidacy.id),
    anonymizationCase,
  });

  logger.info(
    {
      anonymizationCase,
      // Candidacies whose status and candidate inactivity match, but not the other case conditions
      // (for admissible candidacies: no admissibility decided more than 10 years ago)
      candidaciesNotMatchingAdditionalConditionsCount:
        candidaciesAtCaseStatusCount - candidacies.length,
      candidaciesToAnonymizeCount: candidaciesToAnonymize.length,
      anonymizedCandidaciesCount: result.anonymizedCandidacyIds.length,
      failedCandidaciesCount: result.failedCandidacies.length,
    },
    `Anonymisation des candidatures des candidats inactifs terminée (${anonymizationCase})`,
  );

  return result;
};

/**
 * Anonymizes the candidacies of inactive candidates, case by case:
 * - NOT_ADMISSIBLE: candidacies that never went further than a feasibility file sent to the certifier,
 *   incomplete or not admissible, of candidates inactive for 3 years
 * - ADMISSIBLE: admissible candidacies, up to the jury, of candidates inactive for 10 years
 *   whose admissibility was decided more than 10 years ago
 * Archived candidacies are included, according to their status before archiving.
 * The candidate's other candidacies and its account are not modified.
 * At most maxCandidaciesPerRun candidacies are processed per case.
 */
export const anonymizeInactiveCandidatesCandidacies = async ({
  maxCandidaciesPerRun = DEFAULT_MAX_CANDIDACIES_PER_RUN,
}: { maxCandidaciesPerRun?: number } = {}) => {
  const notAdmissible = await anonymizeInactiveCandidatesCandidaciesOfCase(
    "NOT_ADMISSIBLE",
    { maxCandidaciesPerRun },
  );
  const admissible = await anonymizeInactiveCandidatesCandidaciesOfCase(
    "ADMISSIBLE",
    { maxCandidaciesPerRun },
  );

  return { notAdmissible, admissible };
};
