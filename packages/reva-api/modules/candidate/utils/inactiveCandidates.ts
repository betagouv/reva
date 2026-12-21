import { Prisma } from "@prisma/client";
import { max } from "date-fns";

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
