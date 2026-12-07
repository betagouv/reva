import { TimeBeforeAccountAnonymization } from "@prisma/client";
import { addDays, addHours, format, max, subDays, subYears } from "date-fns";

import * as EmailModule from "@/modules/shared/email/sendEmailUsingTemplate";
import { prismaClient } from "@/prisma/client";
import { createAccountHelper } from "@/test/helpers/entities/create-account-helper";

import { sendDisabledAccountsAnonymizationWarningEmails } from "./sendDisabledAccountsAnonymizationWarningEmails";

const TEMPLATE_ID = 792;

// Creates a disabled account whose scheduled anonymization date is at the given date
const createAccountAnonymizedAt = (
  anonymizationDate: Date,
  overrides: Parameters<typeof createAccountHelper>[0] = {},
) =>
  createAccountHelper({
    disabledAt: subYears(anonymizationDate, 1),
    ...overrides,
  });

const getWarnings = async (accountId: string) =>
  (
    await prismaClient.accountAnonymizationWarning.findMany({
      where: { accountId },
      orderBy: { sentAt: "asc" },
    })
  ).map((w) => w.timeBeforeAnonymization);

const createWarning = (
  accountId: string,
  timeBeforeAnonymization: TimeBeforeAccountAnonymization,
  sentAt: Date,
) =>
  prismaClient.accountAnonymizationWarning.create({
    data: { accountId, timeBeforeAnonymization, sentAt },
  });

describe("sendDisabledAccountsAnonymizationWarningEmails", () => {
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
    "sends the %s warning when the anonymization is %s days away",
    async (
      _label: string,
      daysLeft: number,
      expectedWarning: TimeBeforeAccountAnonymization,
    ) => {
      const anonymizationDate = addHours(new Date(), daysLeft * 24);
      const account = await createAccountAnonymizedAt(anonymizationDate);

      await sendDisabledAccountsAnonymizationWarningEmails();

      expect(await getWarnings(account.id)).toEqual([expectedWarning]);
      expect(sendEmailSpy).toHaveBeenCalledExactlyOnceWith({
        to: { email: account.email },
        templateId: TEMPLATE_ID,
        params: {
          accountEmail: account.email,
          accountFullName: `${account.firstname} ${account.lastname}`,
          accountDisabledDate: format(account.disabledAt!, "dd/MM/yyyy"),
          accountAnonymizationDate: format(
            max([anonymizationDate, addDays(new Date(), 1)]),
            "dd/MM/yyyy",
          ),
        },
      });
    },
  );

  test("sends nothing more than 6 weeks before, nor to enabled, API or anonymized accounts", async () => {
    const soon = addDays(new Date(), 10);
    await createAccountAnonymizedAt(addDays(new Date(), 50));
    await createAccountHelper();
    await createAccountAnonymizedAt(soon, { isApiUser: true });
    await createAccountAnonymizedAt(soon, { anonymizedAt: new Date() });

    await sendDisabledAccountsAnonymizationWarningEmails();

    expect(sendEmailSpy).not.toHaveBeenCalled();
  });

  test("only sends the 24h warning, dated tomorrow, to accounts past their anonymization date", async () => {
    const account = await createAccountAnonymizedAt(subDays(new Date(), 90));

    await sendDisabledAccountsAnonymizationWarningEmails();
    await sendDisabledAccountsAnonymizationWarningEmails();

    expect(await getWarnings(account.id)).toEqual(["ONE_DAY"]);
    expect(sendEmailSpy).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        params: expect.objectContaining({
          accountAnonymizationDate: format(
            addDays(new Date(), 1),
            "dd/MM/yyyy",
          ),
        }),
      }),
    );
  });

  test("sends the 2 weeks warning after the 6 weeks one", async () => {
    const account = await createAccountAnonymizedAt(addDays(new Date(), 10));
    await createWarning(account.id, "SIX_WEEKS", subDays(new Date(), 32));

    await sendDisabledAccountsAnonymizationWarningEmails();

    expect(await getWarnings(account.id)).toEqual(["SIX_WEEKS", "TWO_WEEKS"]);
  });

  test("ignores warnings sent before the account was last disabled", async () => {
    const account = await createAccountAnonymizedAt(addDays(new Date(), 30));
    await createWarning(account.id, "ONE_DAY", subDays(account.disabledAt!, 1));

    await sendDisabledAccountsAnonymizationWarningEmails();

    expect(await getWarnings(account.id)).toEqual(["ONE_DAY", "SIX_WEEKS"]);
  });

  test("retries a failed email on the next run without blocking the others", async () => {
    const failing = await createAccountAnonymizedAt(addDays(new Date(), 5));
    const succeeding = await createAccountAnonymizedAt(addDays(new Date(), 10));
    sendEmailSpy.mockResolvedValueOnce(false);

    await sendDisabledAccountsAnonymizationWarningEmails();
    expect(await getWarnings(failing.id)).toEqual([]);
    expect(await getWarnings(succeeding.id)).toEqual(["TWO_WEEKS"]);

    await sendDisabledAccountsAnonymizationWarningEmails();
    expect(await getWarnings(failing.id)).toEqual(["TWO_WEEKS"]);
    expect(sendEmailSpy).toHaveBeenCalledTimes(3);
  });

  test("sends at most maxEmailsPerRun emails, upcoming deadlines first", async () => {
    const pastDue = await createAccountAnonymizedAt(subDays(new Date(), 90));
    const inTenDays = await createAccountAnonymizedAt(addDays(new Date(), 10));

    await sendDisabledAccountsAnonymizationWarningEmails({
      maxEmailsPerRun: 1,
    });
    expect(await getWarnings(inTenDays.id)).toEqual(["TWO_WEEKS"]);
    expect(await getWarnings(pastDue.id)).toEqual([]);

    await sendDisabledAccountsAnonymizationWarningEmails({
      maxEmailsPerRun: 1,
    });
    expect(await getWarnings(pastDue.id)).toEqual(["ONE_DAY"]);
  });
});
