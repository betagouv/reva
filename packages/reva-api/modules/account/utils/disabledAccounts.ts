import { AccountAnonymizationWarning } from "@prisma/client";
import { addYears } from "date-fns";

export const ANONYMIZATION_DELAY_AFTER_DISABLING_IN_YEARS = 1;

export const getScheduledAnonymizationDate = (disabledAt: Date) =>
  addYears(disabledAt, ANONYMIZATION_DELAY_AFTER_DISABLING_IN_YEARS);

/**
 * Warnings sent since the account was last disabled.
 * A warning sent before (account re-enabled then disabled again) is ignored.
 */
export const getCurrentDisablingCycleWarnings = ({
  disabledAt,
  anonymizationWarnings,
}: {
  disabledAt: Date | null;
  anonymizationWarnings: AccountAnonymizationWarning[];
}) =>
  anonymizationWarnings.filter(
    (warning) => disabledAt && warning.sentAt >= disabledAt,
  );

/**
 * Prisma filter for non-API, not yet anonymized accounts disabled before the given date.
 */
export const disabledBeforeWhereClause = (date: Date) => ({
  isApiUser: false,
  anonymizedAt: null,
  disabledAt: { lt: date },
});
