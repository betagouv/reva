import { subDays, subYears } from "date-fns";

import { logger } from "@/modules/shared/logger/logger";
import { prismaClient } from "@/prisma/client";

import {
  ANONYMIZATION_DELAY_AFTER_DISABLING_IN_YEARS,
  disabledBeforeWhereClause,
  getCurrentDisablingCycleWarnings,
} from "../utils/disabledAccounts";

import { anonymizeAccounts } from "./anonymizeAccounts";

const DEFAULT_MAX_ACCOUNTS_PER_RUN = 500;

/**
 * Anonymizes every non-API account disabled for more than a year,
 * whether it was disabled automatically for inactivity or manually,
 * provided its 24h warning email was sent at least 24h ago since it was disabled.
 * At most maxAccountsPerRun accounts (the oldest disabled first) are processed;
 * the remaining ones are anonymized on the next runs.
 */
export const anonymizeDisabledAccounts = async ({
  maxAccountsPerRun = DEFAULT_MAX_ACCOUNTS_PER_RUN,
}: { maxAccountsPerRun?: number } = {}) => {
  const now = new Date();
  const oneDayAgo = subDays(now, 1);

  const disabledAccounts = await prismaClient.account.findMany({
    where: disabledBeforeWhereClause(
      subYears(now, ANONYMIZATION_DELAY_AFTER_DISABLING_IN_YEARS),
    ),
    include: {
      anonymizationWarnings: { where: { timeBeforeAnonymization: "ONE_DAY" } },
    },
    orderBy: { disabledAt: "asc" },
  });

  const warnedAccounts = disabledAccounts.filter((account) =>
    getCurrentDisablingCycleWarnings(account).some(
      (warning) => warning.sentAt <= oneDayAgo,
    ),
  );

  const accountsToAnonymize = warnedAccounts.slice(0, maxAccountsPerRun);

  const result = await anonymizeAccounts({
    accountIds: accountsToAnonymize.map((a) => a.id),
  });

  logger.info(
    {
      notYetWarnedAccountsCount:
        disabledAccounts.length - warnedAccounts.length,
      accountsToAnonymizeCount: accountsToAnonymize.length,
      anonymizedAccountsCount: result.anonymizedAccounts.length,
      failedAccountsCount: result.failedAccounts.length,
    },
    "Anonymisation des comptes désactivés terminée",
  );

  return result;
};
