import { Prisma } from "@prisma/client";

/**
 * A dematerialized feasibility file is created empty as soon as the DF page is opened:
 * it is considered started only once it holds some content.
 */
const startedDematerializedFeasibilityFileWhereClause: Prisma.DematerializedFeasibilityFileWhereInput =
  {
    OR: [
      { certificationPartComplete: true },
      { prerequisitesPartComplete: true },
      { attachmentsPartComplete: true },
      { competenceBlocsPartCompletion: { not: "TO_COMPLETE" } },
      { eligibilityRequirement: { not: null } },
      { swornStatementFileId: { not: null } },
      { option: { not: null } },
      { firstForeignLanguage: { not: null } },
      { complementExperienceParcoursVise: { not: null } },
      { sentToCandidateAt: { not: null } },
      { attachments: { some: {} } },
      { dffCertificationCompetenceBlocs: { some: {} } },
      { dffCertificationCompetenceDetails: { some: {} } },
      { prerequisites: { some: {} } },
    ],
  };

const startedFeasibilityWhereClause: Prisma.FeasibilityWhereInput = {
  OR: [
    { feasibilityFileSentAt: { not: null } },
    {
      dematerializedFeasibilityFile:
        startedDematerializedFeasibilityFileWhereClause,
    },
  ],
};

/**
 * Prisma filter for draft candidacies:
 * - accompagné: never sent to the AAP
 * - autonome: feasibility file (dematerialized or PDF) not started
 * Archived candidacies are never considered drafts.
 */
export const draftCandidacyWhereClause: Prisma.CandidacyWhereInput = {
  status: "PROJET",
  sentAt: null,
  candidacyStatuses: { every: { status: { in: ["PROJET", "ARCHIVE"] } } },
  Feasibility: { none: startedFeasibilityWhereClause },
};
