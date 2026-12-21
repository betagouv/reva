import { CandidateDeletionWarning, Prisma } from "@prisma/client";
import { addYears, max } from "date-fns";

import { draftCandidacyWhereClause } from "@/modules/candidacy/utils/draftCandidacy";

export const CANDIDATE_INACTIVITY_PERIOD_IN_YEARS = 3;

type CandidateActivityDates = {
  createdAt: Date;
  lastLoginViaPasswordAt: Date | null;
  lastLoginViaMagicLinkAt: Date | null;
  lastLoginViaFranceConnectAt: Date | null;
};

/**
 * Most recent activity of a candidate: its creation or its last login (password, magic link or FranceConnect).
 * A NULL login date counts as the epoch.
 */
export const getCandidateLastActivityDate = ({
  createdAt,
  lastLoginViaPasswordAt,
  lastLoginViaMagicLinkAt,
  lastLoginViaFranceConnectAt,
}: CandidateActivityDates) =>
  max([
    createdAt,
    lastLoginViaPasswordAt ?? 0,
    lastLoginViaMagicLinkAt ?? 0,
    lastLoginViaFranceConnectAt ?? 0,
  ]);

export const getCandidateScheduledDeletionDate = (
  candidate: CandidateActivityDates,
) =>
  addYears(
    getCandidateLastActivityDate(candidate),
    CANDIDATE_INACTIVITY_PERIOD_IN_YEARS,
  );

/**
 * Deletion warnings sent during the current inactivity cycle.
 * A warning sent before the last activity belongs to a previous cycle and is ignored.
 */
export const getCurrentInactivityCycleDeletionWarnings = (
  candidate: CandidateActivityDates & {
    deletionWarnings: CandidateDeletionWarning[];
  },
) => {
  const lastActivityDate = getCandidateLastActivityDate(candidate);
  return candidate.deletionWarnings.filter(
    (warning) => warning.sentAt >= lastActivityDate,
  );
};

/**
 * Prisma filter for candidates whose whole account is deleted once inactive:
 * all their candidacies are drafts, or they have none.
 */
export const fullyDeletableCandidateWhereClause: Prisma.CandidateWhereInput = {
  candidacies: { every: draftCandidacyWhereClause },
};

/**
 * Prisma filter for candidates whose creation and last logins are all before the given date.
 */
export const inactiveCandidateSinceWhereClause = (
  date: Date,
): Prisma.CandidateWhereInput => ({
  AND: [
    { createdAt: { lt: date } },
    {
      OR: [
        { lastLoginViaPasswordAt: null },
        { lastLoginViaPasswordAt: { lt: date } },
      ],
    },
    {
      OR: [
        { lastLoginViaMagicLinkAt: null },
        { lastLoginViaMagicLinkAt: { lt: date } },
      ],
    },
    {
      OR: [
        { lastLoginViaFranceConnectAt: null },
        { lastLoginViaFranceConnectAt: { lt: date } },
      ],
    },
  ],
});
