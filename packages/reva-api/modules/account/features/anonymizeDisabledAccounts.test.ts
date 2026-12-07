import { subDays, subHours, subMonths, subYears } from "date-fns";

import * as getKeycloakAdminModule from "@/modules/shared/auth/getKeycloakAdmin";
import { prismaClient } from "@/prisma/client";
import { createAccountHelper } from "@/test/helpers/entities/create-account-helper";

import { anonymizeDisabledAccounts } from "./anonymizeDisabledAccounts";

const TWO_YEARS_AGO = subYears(new Date(), 2);
const THIRTEEN_MONTHS_AGO = subMonths(new Date(), 13);
const ELEVEN_MONTHS_AGO = subMonths(new Date(), 11);

const mockKeycloakAdmin = () =>
  vi.spyOn(getKeycloakAdminModule, "getKeycloakAdmin").mockImplementation(
    () =>
      Promise.resolve({
        users: {
          findOne: vi.fn().mockResolvedValue({}),
          update: vi.fn().mockResolvedValue(undefined),
        },
      }) as unknown as ReturnType<
        typeof getKeycloakAdminModule.getKeycloakAdmin
      >,
  );

const getAnonymizedAccountIds = async (
  options?: Parameters<typeof anonymizeDisabledAccounts>[0],
) =>
  (await anonymizeDisabledAccounts(options)).anonymizedAccounts
    .map((a) => a.id)
    .sort();

// Creates an account whose 24h anonymization warning was sent at the given date
const createWarnedAccount = async (
  args: Parameters<typeof createAccountHelper>[0],
  sentAt = subHours(new Date(), 25),
) => {
  const account = await createAccountHelper(args);
  await prismaClient.accountAnonymizationWarning.create({
    data: { accountId: account.id, timeBeforeAnonymization: "ONE_DAY", sentAt },
  });
  return account;
};

describe("anonymizeDisabledAccounts", () => {
  beforeEach(() => {
    mockKeycloakAdmin();
  });

  test("anonymizes accounts disabled more than a year ago", async () => {
    const account = await createWarnedAccount({
      disabledAt: THIRTEEN_MONTHS_AGO,
    });

    expect(await getAnonymizedAccountIds()).toEqual([account.id]);
  });

  test("ignores enabled, recently disabled, API and already anonymized accounts", async () => {
    await createWarnedAccount({ lastLoginAt: TWO_YEARS_AGO });
    await createWarnedAccount({ disabledAt: ELEVEN_MONTHS_AGO });
    await createWarnedAccount({
      disabledAt: THIRTEEN_MONTHS_AGO,
      isApiUser: true,
    });
    await createWarnedAccount({
      disabledAt: TWO_YEARS_AGO,
      anonymizedAt: THIRTEEN_MONTHS_AGO,
    });

    expect(await getAnonymizedAccountIds()).toEqual([]);
  });

  test("anonymizes at most maxAccountsPerRun accounts, the oldest disabled first", async () => {
    const oldest = await createWarnedAccount({ disabledAt: TWO_YEARS_AGO });
    await createWarnedAccount({ disabledAt: THIRTEEN_MONTHS_AGO });

    expect(await getAnonymizedAccountIds({ maxAccountsPerRun: 1 })).toEqual([
      oldest.id,
    ]);
  });

  test("ignores accounts whose 24h warning was not sent or was sent less than 24h ago", async () => {
    await createAccountHelper({ disabledAt: THIRTEEN_MONTHS_AGO });
    await createWarnedAccount(
      { disabledAt: THIRTEEN_MONTHS_AGO },
      subHours(new Date(), 23),
    );

    expect(await getAnonymizedAccountIds()).toEqual([]);
  });

  test("ignores a 24h warning sent before the account was last disabled", async () => {
    await createWarnedAccount(
      { disabledAt: THIRTEEN_MONTHS_AGO },
      subDays(THIRTEEN_MONTHS_AGO, 1),
    );

    expect(await getAnonymizedAccountIds()).toEqual([]);
  });
});
