import { CandidacyStatusStep, Prisma } from "@prisma/client";
import { subYears } from "date-fns";

import { inactiveCandidateSinceWhereClause } from "@/modules/candidate/utils/inactiveCandidates";

import { draftCandidacyWhereClause } from "./draftCandidacy";

export type CandidacyAnonymizationCase = "NOT_ADMISSIBLE" | "ADMISSIBLE";

const ADMISSIBILITY_RETENTION_PERIOD_IN_YEARS = 10;

type CandidacyAnonymizationCaseConfig = {
  statuses: CandidacyStatusStep[];
  candidateInactivityPeriodInYears: number;
  additionalWhereClause: (now: Date) => Prisma.CandidacyWhereInput;
};

const CANDIDACY_ANONYMIZATION_CASES: Record<
  CandidacyAnonymizationCase,
  CandidacyAnonymizationCaseConfig
> = {
  /**
   * Candidacies sent to the AAP (or whose feasibility file was started),
   * up to a feasibility file sent to the certifier, incomplete or not admissible,
   * of candidates inactive for 3 years.
   */
  NOT_ADMISSIBLE: {
    statuses: [
      "VALIDATION",
      "PRISE_EN_CHARGE",
      "PARCOURS_ENVOYE",
      "PARCOURS_CONFIRME",
      "DOSSIER_FAISABILITE_ENVOYE",
      "DOSSIER_FAISABILITE_INCOMPLET",
      "DOSSIER_FAISABILITE_NON_RECEVABLE",
    ],
    candidateInactivityPeriodInYears: 3,
    additionalWhereClause: () => ({}),
  },
  /**
   * Admissible candidacies, up to the jury whatever its result,
   * of candidates inactive for 10 years, whose admissibility was decided more than 10 years ago.
   */
  ADMISSIBLE: {
    statuses: [
      "DOSSIER_FAISABILITE_RECEVABLE",
      "DOSSIER_DE_VALIDATION_ENVOYE",
      "DOSSIER_DE_VALIDATION_SIGNALE",
      "DOSSIER_PRO",
      "CERTIFICATION",
    ],
    candidateInactivityPeriodInYears: 10,
    additionalWhereClause: (now) => ({
      Feasibility: {
        some: {
          decision: "ADMISSIBLE",
          decisionSentAt: {
            lt: subYears(now, ADMISSIBILITY_RETENTION_PERIOD_IN_YEARS),
          },
        },
      },
    }),
  },
};

/**
 * Prisma filter for the not yet anonymized, non-draft candidacies at one of the case statuses
 * (archived ones included) whose candidate is inactive for the case period.
 * Use isAnonymizableCandidacy to check the status of archived candidacies before archiving.
 * Does not apply the case additional conditions: see additionalAnonymizationWhereClause.
 */
export const anonymizableCandidacyStatusWhereClause = (
  anonymizationCase: CandidacyAnonymizationCase,
  now: Date,
): Prisma.CandidacyWhereInput => {
  const { statuses, candidateInactivityPeriodInYears } =
    CANDIDACY_ANONYMIZATION_CASES[anonymizationCase];

  return {
    anonymizedAt: null,
    NOT: draftCandidacyWhereClause,
    status: { in: [...statuses, "ARCHIVE"] },
    candidate: inactiveCandidateSinceWhereClause(
      subYears(now, candidateInactivityPeriodInYears),
    ),
  };
};

/**
 * Prisma filter for the case conditions other than the status and the candidate inactivity.
 */
export const additionalAnonymizationWhereClause = (
  anonymizationCase: CandidacyAnonymizationCase,
  now: Date,
) =>
  CANDIDACY_ANONYMIZATION_CASES[anonymizationCase].additionalWhereClause(now);

const lastStatusBeforeArchiving = (
  candidacyStatuses: { status: CandidacyStatusStep; createdAt: Date }[],
) =>
  candidacyStatuses
    .filter((candidacyStatus) => candidacyStatus.status !== "ARCHIVE")
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]?.status;

/**
 * A candidacy belongs to the case when its status is one of the case statuses,
 * or, once archived, when its last status before archiving was.
 */
export const isAnonymizableCandidacy = (
  anonymizationCase: CandidacyAnonymizationCase,
  {
    status,
    candidacyStatuses,
  }: {
    status: CandidacyStatusStep;
    candidacyStatuses: { status: CandidacyStatusStep; createdAt: Date }[];
  },
) => {
  const { statuses } = CANDIDACY_ANONYMIZATION_CASES[anonymizationCase];
  const effectiveStatus =
    status === "ARCHIVE"
      ? lastStatusBeforeArchiving(candidacyStatuses)
      : status;

  return !!effectiveStatus && statuses.includes(effectiveStatus);
};
