import { Candidate, TimeBeforeCandidateDeletion } from "@prisma/client";
import { addDays, addHours, max, subDays, subYears } from "date-fns";

import { formatDateWithoutTimestamp } from "@/modules/shared/date/formatDateWithoutTimestamp";
import * as EmailModule from "@/modules/shared/email/sendEmailUsingTemplate";
import { prismaClient } from "@/prisma/client";
import { createCandidacyHelper } from "@/test/helpers/entities/create-candidacy-helper";
import { createCandidateHelper } from "@/test/helpers/entities/create-candidate-helper";

import { sendInactiveCandidatesDeletionWarningEmails } from "./sendInactiveCandidatesDeletionWarningEmails";

const TEMPLATE_ID = 793;

// Creates a candidate, never logged in, whose scheduled deletion date is at the given date
const createCandidateDeletedAt = (
  deletionDate: Date,
  overrides: Partial<Candidate> = {},
) =>
  createCandidateHelper({
    createdAt: subYears(deletionDate, 3),
    ...overrides,
  });

const createCandidacyForCandidate = ({
  candidateId,
  sent,
}: {
  candidateId: string;
  sent: boolean;
}) =>
  createCandidacyHelper({
    candidacyActiveStatus: sent ? "VALIDATION" : "PROJET",
    candidacyArgs: { candidateId, sentAt: sent ? new Date() : null },
  });

const getWarnings = async (candidateId: string) =>
  (
    await prismaClient.candidateDeletionWarning.findMany({
      where: { candidateId },
      orderBy: { sentAt: "asc" },
    })
  ).map((w) => w.timeBeforeDeletion);

const createWarning = (
  candidateId: string,
  timeBeforeDeletion: TimeBeforeCandidateDeletion,
  sentAt: Date,
) =>
  prismaClient.candidateDeletionWarning.create({
    data: { candidateId, timeBeforeDeletion, sentAt },
  });

describe("sendInactiveCandidatesDeletionWarningEmails", () => {
  const mockSendEmail = () =>
    vi.spyOn(EmailModule, "sendEmailUsingTemplate").mockResolvedValue(true);
  let sendEmailSpy: ReturnType<typeof mockSendEmail>;

  beforeEach(() => {
    sendEmailSpy = mockSendEmail();
  });

  test.each([
    ["6 weeks", 41, "SIX_WEEKS"],
    ["2 weeks", 13, "TWO_WEEKS"],
    ["24h", 0.5, "ONE_DAY"],
  ] as const)(
    "sends the %s warning when the deletion is %s days away",
    async (
      _label: string,
      daysLeft: number,
      expectedWarning: TimeBeforeCandidateDeletion,
    ) => {
      const deletionDate = addHours(new Date(), daysLeft * 24);
      const candidate = await createCandidateDeletedAt(deletionDate);

      await sendInactiveCandidatesDeletionWarningEmails();

      expect(await getWarnings(candidate.id)).toEqual([expectedWarning]);
      expect(sendEmailSpy).toHaveBeenCalledExactlyOnceWith({
        to: { email: candidate.email },
        templateId: TEMPLATE_ID,
        params: {
          candidateEmail: candidate.email,
          candidateFullName: `${candidate.firstname} ${candidate.lastname}`,
          candidateDeletionDate: formatDateWithoutTimestamp(
            max([deletionDate, addDays(new Date(), 1)]),
          ),
        },
      });
    },
  );

  test("computes the deletion date from the most recent login", async () => {
    const deletionDate = addDays(new Date(), 10);
    const candidate = await createCandidateDeletedAt(deletionDate, {
      createdAt: subYears(new Date(), 10),
      lastLoginViaFranceConnectAt: subYears(deletionDate, 3),
    });

    await sendInactiveCandidatesDeletionWarningEmails();

    expect(await getWarnings(candidate.id)).toEqual(["TWO_WEEKS"]);
  });

  test("warns a candidate whose candidacies are all drafts", async () => {
    const candidate = await createCandidateDeletedAt(addDays(new Date(), 10));
    await createCandidacyForCandidate({
      candidateId: candidate.id,
      sent: false,
    });

    await sendInactiveCandidatesDeletionWarningEmails();

    expect(await getWarnings(candidate.id)).toEqual(["TWO_WEEKS"]);
  });

  test("sends nothing more than 6 weeks before, nor to candidates keeping their account", async () => {
    const soon = addDays(new Date(), 10);
    await createCandidateDeletedAt(addDays(new Date(), 50));
    await createCandidateDeletedAt(soon, {
      lastLoginViaPasswordAt: subDays(new Date(), 1),
    });
    const candidateWithSentCandidacy = await createCandidateDeletedAt(soon);
    await createCandidacyForCandidate({
      candidateId: candidateWithSentCandidacy.id,
      sent: false,
    });
    await createCandidacyForCandidate({
      candidateId: candidateWithSentCandidacy.id,
      sent: true,
    });

    await sendInactiveCandidatesDeletionWarningEmails();

    expect(sendEmailSpy).not.toHaveBeenCalled();
  });

  test("only sends the 24h warning, dated tomorrow, to candidates past their deletion date", async () => {
    const candidate = await createCandidateDeletedAt(subDays(new Date(), 90));

    await sendInactiveCandidatesDeletionWarningEmails();
    await sendInactiveCandidatesDeletionWarningEmails();

    expect(await getWarnings(candidate.id)).toEqual(["ONE_DAY"]);
    expect(sendEmailSpy).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        params: expect.objectContaining({
          candidateDeletionDate: formatDateWithoutTimestamp(
            addDays(new Date(), 1),
          ),
        }),
      }),
    );
  });

  test("sends the 2 weeks warning after the 6 weeks one", async () => {
    const candidate = await createCandidateDeletedAt(addDays(new Date(), 10));
    await createWarning(candidate.id, "SIX_WEEKS", subDays(new Date(), 32));

    await sendInactiveCandidatesDeletionWarningEmails();

    expect(await getWarnings(candidate.id)).toEqual(["SIX_WEEKS", "TWO_WEEKS"]);
  });

  test("ignores warnings sent before the last activity of the candidate", async () => {
    const candidate = await createCandidateDeletedAt(addDays(new Date(), 30));
    await createWarning(
      candidate.id,
      "ONE_DAY",
      subDays(candidate.createdAt, 1),
    );

    await sendInactiveCandidatesDeletionWarningEmails();

    expect(await getWarnings(candidate.id)).toEqual(["ONE_DAY", "SIX_WEEKS"]);
  });

  test("retries a failed email on the next run without blocking the others", async () => {
    const failing = await createCandidateDeletedAt(addDays(new Date(), 5));
    const succeeding = await createCandidateDeletedAt(addDays(new Date(), 10));
    sendEmailSpy.mockResolvedValueOnce(false);

    await sendInactiveCandidatesDeletionWarningEmails();
    expect(await getWarnings(failing.id)).toEqual([]);
    expect(await getWarnings(succeeding.id)).toEqual(["TWO_WEEKS"]);

    await sendInactiveCandidatesDeletionWarningEmails();
    expect(await getWarnings(failing.id)).toEqual(["TWO_WEEKS"]);
    expect(sendEmailSpy).toHaveBeenCalledTimes(3);
  });

  test("sends at most maxEmailsPerRun emails, upcoming deadlines first", async () => {
    const pastDue = await createCandidateDeletedAt(subDays(new Date(), 90));
    const inTenDays = await createCandidateDeletedAt(addDays(new Date(), 10));

    await sendInactiveCandidatesDeletionWarningEmails({ maxEmailsPerRun: 1 });
    expect(await getWarnings(inTenDays.id)).toEqual(["TWO_WEEKS"]);
    expect(await getWarnings(pastDue.id)).toEqual([]);

    await sendInactiveCandidatesDeletionWarningEmails({ maxEmailsPerRun: 1 });
    expect(await getWarnings(pastDue.id)).toEqual(["ONE_DAY"]);
  });
});
