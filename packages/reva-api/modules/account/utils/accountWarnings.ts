import { addDays, addWeeks } from "date-fns";

export const FIRST_WARNING_DELAY_IN_WEEKS = 6;

// Ordered from least to most urgent
const TIMES_BEFORE_DEADLINE_BY_URGENCY = [
  "SIX_WEEKS",
  "TWO_WEEKS",
  "ONE_DAY",
] as const;

type TimeBeforeDeadline = (typeof TIMES_BEFORE_DEADLINE_BY_URGENCY)[number];

export const getTimeBeforeDeadlineToWarnAbout = (
  deadline: Date,
  now: Date,
): TimeBeforeDeadline => {
  if (deadline <= addDays(now, 1)) {
    return "ONE_DAY";
  }
  if (deadline <= addWeeks(now, 2)) {
    return "TWO_WEEKS";
  }
  return "SIX_WEEKS";
};

/**
 * A warning counts as sent when the same one or a more urgent one was sent.
 */
export const isWarningAlreadySent = (
  timeBeforeDeadline: TimeBeforeDeadline,
  alreadyWarnedTimesBeforeDeadline: TimeBeforeDeadline[],
) => {
  const urgency = TIMES_BEFORE_DEADLINE_BY_URGENCY.indexOf(timeBeforeDeadline);
  return alreadyWarnedTimesBeforeDeadline.some(
    (sent) => TIMES_BEFORE_DEADLINE_BY_URGENCY.indexOf(sent) >= urgency,
  );
};

/**
 * Upcoming deadlines first (soonest first), then accounts already past their deadline:
 * those are only processed once warned, so they can wait a few days.
 */
export const compareDeadlinesByUrgency = (now: Date) => (a: Date, b: Date) => {
  const aIsPastDue = a < now;
  const bIsPastDue = b < now;
  if (aIsPastDue !== bIsPastDue) {
    return aIsPastDue ? 1 : -1;
  }
  return a.getTime() - b.getTime();
};
