import { subYears } from "date-fns";

import { logger } from "@/modules/shared/logger/logger";
import { prismaClient } from "@/prisma/client";

import { anonymizeAccounts } from "./anonymizeAccounts";

const DEFAULT_MAX_ACCOUNTS_PER_RUN = 500;

const ANONYMIZATION_DELAY_AFTER_DISABLING_IN_YEARS = 1;

/**
 * Anonymizes every non-API account disabled for more than a year,
 * whether it was disabled automatically for inactivity or manually.
 * At most maxAccountsPerRun accounts (the oldest disabled first) are processed;
 * the remaining ones are anonymized on the next runs.
 */
export const anonymizeDisabledAccounts = async ({
  maxAccountsPerRun = DEFAULT_MAX_ACCOUNTS_PER_RUN,
}: { maxAccountsPerRun?: number } = {}) => {
  const accountsToAnonymize = await prismaClient.account.findMany({
    where: {
      isApiUser: false,
      anonymizedAt: null,
      disabledAt: {
        lt: subYears(new Date(), ANONYMIZATION_DELAY_AFTER_DISABLING_IN_YEARS),
      },
    },
    select: { id: true },
    orderBy: { disabledAt: "asc" },
    take: maxAccountsPerRun,
  });

  const result = await anonymizeAccounts({
    accountIds: accountsToAnonymize.map((a) => a.id),
  });

  logger.info(
    {
      accountsToAnonymizeCount: accountsToAnonymize.length,
      anonymizedAccountsCount: result.anonymizedAccounts.length,
      failedAccountsCount: result.failedAccounts.length,
    },
    "Anonymisation des comptes désactivés terminée",
  );

  return result;
};
