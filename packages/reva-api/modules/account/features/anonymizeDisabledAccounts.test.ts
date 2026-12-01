import { subMonths, subYears } from "date-fns";

import * as getKeycloakAdminModule from "@/modules/shared/auth/getKeycloakAdmin";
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

describe("anonymizeDisabledAccounts", () => {
  beforeEach(() => {
    mockKeycloakAdmin();
  });

  test("anonymizes accounts disabled more than a year ago", async () => {
    const account = await createAccountHelper({
      disabledAt: THIRTEEN_MONTHS_AGO,
    });

    expect(await getAnonymizedAccountIds()).toEqual([account.id]);
  });

  test("ignores enabled, recently disabled, API and already anonymized accounts", async () => {
    await createAccountHelper({ lastLoginAt: TWO_YEARS_AGO });
    await createAccountHelper({ disabledAt: ELEVEN_MONTHS_AGO });
    await createAccountHelper({
      disabledAt: THIRTEEN_MONTHS_AGO,
      isApiUser: true,
    });
    await createAccountHelper({
      disabledAt: TWO_YEARS_AGO,
      anonymizedAt: THIRTEEN_MONTHS_AGO,
    });

    expect(await getAnonymizedAccountIds()).toEqual([]);
  });

  test("anonymizes at most maxAccountsPerRun accounts, the oldest disabled first", async () => {
    const oldest = await createAccountHelper({ disabledAt: TWO_YEARS_AGO });
    await createAccountHelper({ disabledAt: THIRTEEN_MONTHS_AGO });

    expect(await getAnonymizedAccountIds({ maxAccountsPerRun: 1 })).toEqual([
      oldest.id,
    ]);
  });
});
