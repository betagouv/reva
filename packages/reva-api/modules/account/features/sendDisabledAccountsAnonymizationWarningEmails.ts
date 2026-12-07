import { addDays, addWeeks, max, subYears } from "date-fns";

import { logger } from "@/modules/shared/logger/logger";
import { prismaClient } from "@/prisma/client";

import { sendAccountAnonymizationWarningEmail } from "../mail/send-account-anonymization-warning-email";
import {
  compareDeadlinesByUrgency,
  FIRST_WARNING_DELAY_IN_WEEKS,
  getTimeBeforeDeadlineToWarnAbout,
  isWarningAlreadySent,
} from "../utils/accountWarnings";
import {
  ANONYMIZATION_DELAY_AFTER_DISABLING_IN_YEARS,
  disabledBeforeWhereClause,
  getCurrentDisablingCycleWarnings,
  getScheduledAnonymizationDate,
} from "../utils/disabledAccounts";

// Spreads the first wave of warnings over several runs
const DEFAULT_MAX_EMAILS_PER_RUN = 500;

const getPendingWarnings = async (now: Date) => {
  const disabledAccounts = await prismaClient.account.findMany({
    where: disabledBeforeWhereClause(
      subYears(
        addWeeks(now, FIRST_WARNING_DELAY_IN_WEEKS),
        ANONYMIZATION_DELAY_AFTER_DISABLING_IN_YEARS,
      ),
    ),
    include: { anonymizationWarnings: true },
  });

  const compareDeadlines = compareDeadlinesByUrgency(now);

  return disabledAccounts
    .flatMap((account) => {
      if (!account.disabledAt) {
        return [];
      }
      const scheduledAnonymizationDate = getScheduledAnonymizationDate(
        account.disabledAt,
      );
      return [
        {
          account,
          disabledAt: account.disabledAt,
          scheduledAnonymizationDate,
          timeBeforeAnonymization: getTimeBeforeDeadlineToWarnAbout(
            scheduledAnonymizationDate,
            now,
          ),
        },
      ];
    })
    .filter(
      ({ account, timeBeforeAnonymization }) =>
        !isWarningAlreadySent(
          timeBeforeAnonymization,
          getCurrentDisablingCycleWarnings(account).map(
            (w) => w.timeBeforeAnonymization,
          ),
        ),
    )
    .sort((a, b) =>
      compareDeadlines(
        a.scheduledAnonymizationDate,
        b.scheduledAnonymizationDate,
      ),
    );
};

/**
 * Warns disabled accounts by email 6 weeks, 2 weeks and 24h before their anonymization.
 * Only the most urgent applicable warning is sent: an account already past its anonymization date
 * only receives the 24h warning. Each warning is sent once per disabling.
 * At most maxEmailsPerRun emails are sent; the remaining warnings are sent on the next runs.
 */
export const sendDisabledAccountsAnonymizationWarningEmails = async ({
  maxEmailsPerRun = DEFAULT_MAX_EMAILS_PER_RUN,
}: { maxEmailsPerRun?: number } = {}) => {
  const now = new Date();
  const pendingWarnings = await getPendingWarnings(now);
  const warningsToSend = pendingWarnings.slice(0, maxEmailsPerRun);

  let sentCount = 0;

  for (const {
    account,
    disabledAt,
    scheduledAnonymizationDate,
    timeBeforeAnonymization,
  } of warningsToSend) {
    try {
      const emailSent = await sendAccountAnonymizationWarningEmail({
        email: account.email,
        accountFullName: [account.firstname, account.lastname]
          .filter(Boolean)
          .join(" "),
        accountDisabledDate: disabledAt,
        // Accounts already past their anonymization date are anonymized at the earliest the next day
        accountAnonymizationDate: max([
          scheduledAnonymizationDate,
          addDays(now, 1),
        ]),
      });

      // An unsent warning is not recorded, so it is retried on the next run
      if (!emailSent) {
        throw new Error("Le mail n'a pas pu être envoyé");
      }

      await prismaClient.accountAnonymizationWarning.create({
        data: { accountId: account.id, timeBeforeAnonymization },
      });
      sentCount++;
    } catch (error) {
      logger.error(
        { accountId: account.id, timeBeforeAnonymization, error },
        "Impossible d'envoyer le mail d'avertissement d'anonymisation du compte",
      );
    }
  }

  logger.info(
    {
      sentCount,
      failedCount: warningsToSend.length - sentCount,
      postponedToNextRunCount: pendingWarnings.length - warningsToSend.length,
    },
    "Envoi des mails d'avertissement d'anonymisation des comptes désactivés terminé",
  );
};
