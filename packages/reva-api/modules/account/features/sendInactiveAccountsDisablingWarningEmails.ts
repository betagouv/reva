import { TimeBeforeAccountDisabling } from "@prisma/client";
import { addDays, addWeeks, max, subYears } from "date-fns";

import { logger } from "@/modules/shared/logger/logger";
import { prismaClient } from "@/prisma/client";

import { sendInactiveAccountDisablingWarningEmail } from "../mail/send-inactive-account-disabling-warning-email";
import {
  compareDeadlinesByUrgency,
  FIRST_WARNING_DELAY_IN_WEEKS,
  getTimeBeforeDeadlineToWarnAbout,
  isWarningAlreadySent,
} from "../utils/accountWarnings";
import {
  getCurrentInactivityCycleWarnings,
  getScheduledDisablingDate,
  INACTIVITY_PERIOD_IN_YEARS,
  inactiveSinceWhereClause,
} from "../utils/inactiveAccounts";

// Spreads the first wave of warnings over several runs
const DEFAULT_MAX_EMAILS_PER_RUN = 500;

/**
 * Warns inactive accounts by email 6 weeks, 2 weeks and 24h before their automatic disabling.
 * Only the most urgent applicable warning is sent: an account already past its disabling date
 * only receives the 24h warning. Each warning is sent once per inactivity cycle.
 * At most maxEmailsPerRun emails are sent; the remaining warnings are sent on the next runs.
 */
export const sendInactiveAccountsDisablingWarningEmails = async ({
  maxEmailsPerRun = DEFAULT_MAX_EMAILS_PER_RUN,
}: { maxEmailsPerRun?: number } = {}) => {
  const now = new Date();

  const inactiveAccounts = await prismaClient.account.findMany({
    where: inactiveSinceWhereClause(
      subYears(
        addWeeks(now, FIRST_WARNING_DELAY_IN_WEEKS),
        INACTIVITY_PERIOD_IN_YEARS,
      ),
    ),
    include: { inactivityWarnings: true },
  });

  const compareDeadlines = compareDeadlinesByUrgency(now);

  const pendingWarnings = inactiveAccounts
    .map((account) => {
      const scheduledDisablingDate = getScheduledDisablingDate(account);
      return {
        account,
        scheduledDisablingDate,
        timeBeforeDisabling: getTimeBeforeDeadlineToWarnAbout(
          scheduledDisablingDate,
          now,
        ),
      };
    })
    .filter(
      ({ account, timeBeforeDisabling }) =>
        !isWarningAlreadySent(
          timeBeforeDisabling,
          getCurrentInactivityCycleWarnings(account).map(
            (w) => w.timeBeforeDisabling,
          ),
        ),
    )
    .sort((a, b) =>
      compareDeadlines(a.scheduledDisablingDate, b.scheduledDisablingDate),
    );

  const warningsToSend = pendingWarnings.slice(0, maxEmailsPerRun);

  const sentCountByTimeBeforeDisabling: Record<
    TimeBeforeAccountDisabling,
    number
  > = {
    SIX_WEEKS: 0,
    TWO_WEEKS: 0,
    ONE_DAY: 0,
  };
  let failedCount = 0;

  for (const {
    account,
    scheduledDisablingDate,
    timeBeforeDisabling,
  } of warningsToSend) {
    try {
      const emailSent = await sendInactiveAccountDisablingWarningEmail({
        email: account.email,
        accountFullName: [account.firstname, account.lastname]
          .filter(Boolean)
          .join(" "),
        // Accounts already past their disabling date are disabled at the earliest the next day
        accountDisablingDate: max([scheduledDisablingDate, addDays(now, 1)]),
        accountLastLoginDate: account.lastLoginAt,
      });

      // An unsent warning is not recorded, so it is retried on the next run
      if (!emailSent) {
        failedCount++;
        logger.error(
          { accountId: account.id, timeBeforeDisabling },
          "Le mail d'avertissement de désactivation du compte n'a pas pu être envoyé",
        );
        continue;
      }

      await prismaClient.accountInactivityWarning.create({
        data: { accountId: account.id, timeBeforeDisabling },
      });
      sentCountByTimeBeforeDisabling[timeBeforeDisabling]++;
    } catch (error) {
      failedCount++;
      logger.error(
        { accountId: account.id, timeBeforeDisabling, error },
        "Impossible d'envoyer le mail d'avertissement de désactivation du compte",
      );
    }
  }

  logger.info(
    {
      sentCountByTimeBeforeDisabling,
      failedCount,
      postponedToNextRunCount: pendingWarnings.length - warningsToSend.length,
    },
    "Envoi des mails d'avertissement de désactivation des comptes inactifs terminé",
  );
};
