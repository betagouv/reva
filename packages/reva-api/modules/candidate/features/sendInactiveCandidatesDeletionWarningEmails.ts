import { addDays, addWeeks, max, subYears } from "date-fns";

import {
  compareDeadlinesByUrgency,
  FIRST_WARNING_DELAY_IN_WEEKS,
  getTimeBeforeDeadlineToWarnAbout,
  isWarningAlreadySent,
} from "@/modules/account/utils/accountWarnings";
import { logger } from "@/modules/shared/logger/logger";
import { prismaClient } from "@/prisma/client";

import { sendCandidateDeletionWarningEmail } from "../emails/sendCandidateDeletionWarningEmail";
import {
  CANDIDATE_INACTIVITY_PERIOD_IN_YEARS,
  fullyDeletableCandidateWhereClause,
  getCandidateScheduledDeletionDate,
  getCurrentInactivityCycleDeletionWarnings,
  inactiveCandidateSinceWhereClause,
} from "../utils/inactiveCandidates";

// Spreads the first wave of warnings over several runs
const DEFAULT_MAX_EMAILS_PER_RUN = 500;

const getPendingWarnings = async (now: Date) => {
  const inactiveCandidates = await prismaClient.candidate.findMany({
    where: {
      AND: [
        inactiveCandidateSinceWhereClause(
          subYears(
            addWeeks(now, FIRST_WARNING_DELAY_IN_WEEKS),
            CANDIDATE_INACTIVITY_PERIOD_IN_YEARS,
          ),
        ),
        fullyDeletableCandidateWhereClause,
      ],
    },
    include: { deletionWarnings: true },
  });

  const compareDeadlines = compareDeadlinesByUrgency(now);

  return inactiveCandidates
    .map((candidate) => {
      const scheduledDeletionDate =
        getCandidateScheduledDeletionDate(candidate);
      return {
        candidate,
        scheduledDeletionDate,
        timeBeforeDeletion: getTimeBeforeDeadlineToWarnAbout(
          scheduledDeletionDate,
          now,
        ),
      };
    })
    .filter(
      ({ candidate, timeBeforeDeletion }) =>
        !isWarningAlreadySent(
          timeBeforeDeletion,
          getCurrentInactivityCycleDeletionWarnings(candidate).map(
            (w) => w.timeBeforeDeletion,
          ),
        ),
    )
    .sort((a, b) =>
      compareDeadlines(a.scheduledDeletionDate, b.scheduledDeletionDate),
    );
};

/**
 * Warns inactive candidates by email 6 weeks, 2 weeks and 24h before the deletion of their account.
 * Only candidates whose candidacies are all drafts (or who have none) are warned:
 * the other ones keep their account.
 * Only the most urgent applicable warning is sent: a candidate already past its deletion date
 * only receives the 24h warning. Each warning is sent once per inactivity cycle.
 * At most maxEmailsPerRun emails are sent; the remaining warnings are sent on the next runs.
 */
export const sendInactiveCandidatesDeletionWarningEmails = async ({
  maxEmailsPerRun = DEFAULT_MAX_EMAILS_PER_RUN,
}: { maxEmailsPerRun?: number } = {}) => {
  const now = new Date();
  const pendingWarnings = await getPendingWarnings(now);
  const warningsToSend = pendingWarnings.slice(0, maxEmailsPerRun);

  let sentCount = 0;

  for (const {
    candidate,
    scheduledDeletionDate,
    timeBeforeDeletion,
  } of warningsToSend) {
    try {
      const emailSent = await sendCandidateDeletionWarningEmail({
        email: candidate.email,
        candidateFullName: [candidate.firstname, candidate.lastname]
          .filter(Boolean)
          .join(" "),
        // Candidates already past their deletion date are deleted at the earliest the next day
        candidateDeletionDate: max([scheduledDeletionDate, addDays(now, 1)]),
      });

      // An unsent warning is not recorded, so it is retried on the next run
      if (!emailSent) {
        throw new Error("Le mail n'a pas pu être envoyé");
      }

      await prismaClient.candidateDeletionWarning.create({
        data: { candidateId: candidate.id, timeBeforeDeletion },
      });
      sentCount++;
    } catch (error) {
      logger.error(
        { candidateId: candidate.id, timeBeforeDeletion, error },
        "Impossible d'envoyer le mail d'avertissement de suppression du compte candidat",
      );
    }
  }

  logger.info(
    {
      sentCount,
      failedCount: warningsToSend.length - sentCount,
      postponedToNextRunCount: pendingWarnings.length - warningsToSend.length,
    },
    "Envoi des mails d'avertissement de suppression des comptes candidats inactifs terminé",
  );
};
