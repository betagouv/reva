import { CandidacyStatusStep, Prisma } from "@prisma/client";

import { draftCandidacyWhereClause } from "./draftCandidacy";

/**
 * Statuses of candidacies sent to the AAP (or whose feasibility file was started),
 * up to a feasibility file sent to the certifier, incomplete or not admissible.
 */
const ANONYMIZABLE_CANDIDACY_STATUSES: CandidacyStatusStep[] = [
  "VALIDATION",
  "PRISE_EN_CHARGE",
  "PARCOURS_ENVOYE",
  "PARCOURS_CONFIRME",
  "DOSSIER_FAISABILITE_ENVOYE",
  "DOSSIER_FAISABILITE_INCOMPLET",
  "DOSSIER_FAISABILITE_NON_RECEVABLE",
];

/**
 * Prisma filter for the not yet anonymized, non-draft candidacies that may be anonymized.
 * Archived candidacies are included: use isAnonymizableCandidacy to check their status before archiving.
 */
export const anonymizableCandidacyWhereClause: Prisma.CandidacyWhereInput = {
  anonymizedAt: null,
  NOT: draftCandidacyWhereClause,
  status: { in: [...ANONYMIZABLE_CANDIDACY_STATUSES, "ARCHIVE"] },
};

/**
 * A candidacy is anonymizable when its status is in scope,
 * or, once archived, when its last status before archiving was.
 */
export const isAnonymizableCandidacy = ({
  status,
  candidacyStatuses,
}: {
  status: CandidacyStatusStep;
  candidacyStatuses: { status: CandidacyStatusStep; createdAt: Date }[];
}) => {
  if (status !== "ARCHIVE") {
    return ANONYMIZABLE_CANDIDACY_STATUSES.includes(status);
  }

  const lastStatusBeforeArchiving = candidacyStatuses
    .filter((candidacyStatus) => candidacyStatus.status !== "ARCHIVE")
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]?.status;

  return (
    !!lastStatusBeforeArchiving &&
    ANONYMIZABLE_CANDIDACY_STATUSES.includes(lastStatusBeforeArchiving)
  );
};
