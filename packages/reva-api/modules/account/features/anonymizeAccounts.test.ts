import { subYears } from "date-fns";

import * as getKeycloakAdminModule from "@/modules/shared/auth/getKeycloakAdmin";
import { prismaClient } from "@/prisma/client";
import { createAccountHelper } from "@/test/helpers/entities/create-account-helper";

import { anonymizeAccounts } from "./anonymizeAccounts";

const UUID_PATTERN = "[0-9a-f-]{36}";
const ANONYMIZED_EMAIL_REGEX = new RegExp(
  `^email-anonymise-${UUID_PATTERN}@anonymise\\.invalid$`,
);
const ANONYMIZED_FIRSTNAME_REGEX = new RegExp(
  `^prenom-anonymise-${UUID_PATTERN}$`,
);
const ANONYMIZED_LASTNAME_REGEX = new RegExp(`^nom-anonymise-${UUID_PATTERN}$`);

const TWO_YEARS_AGO = subYears(new Date(), 2);

const mockKeycloakAdmin = ({
  findOne = vi.fn().mockResolvedValue({}),
  update = vi.fn().mockResolvedValue(undefined),
}: {
  findOne?: ReturnType<typeof vi.fn>;
  update?: ReturnType<typeof vi.fn>;
} = {}) => {
  vi.spyOn(getKeycloakAdminModule, "getKeycloakAdmin").mockImplementation(
    () =>
      Promise.resolve({
        users: { findOne, update },
      }) as unknown as ReturnType<
        typeof getKeycloakAdminModule.getKeycloakAdmin
      >,
  );
  return { findOne, update };
};

const getAccount = (accountId: string) =>
  prismaClient.account.findUniqueOrThrow({ where: { id: accountId } });

describe("anonymizeAccounts", () => {
  test("anonymizes a disabled account in the business DB and in Keycloak", async () => {
    const { update } = mockKeycloakAdmin();
    const account = await createAccountHelper({ disabledAt: TWO_YEARS_AGO });

    const { anonymizedAccounts, failedAccounts } = await anonymizeAccounts({
      accountIds: [account.id],
    });

    expect(anonymizedAccounts.map((a) => a.id)).toEqual([account.id]);
    expect(failedAccounts).toEqual([]);

    const anonymizedAccount = await getAccount(account.id);
    expect(anonymizedAccount.email).toMatch(ANONYMIZED_EMAIL_REGEX);
    expect(anonymizedAccount.email).not.toContain(account.id);
    expect(anonymizedAccount.firstname).toMatch(ANONYMIZED_FIRSTNAME_REGEX);
    expect(anonymizedAccount.lastname).toMatch(ANONYMIZED_LASTNAME_REGEX);
    expect(anonymizedAccount.anonymizedAt).not.toBeNull();
    expect(anonymizedAccount.disabledAt).toEqual(TWO_YEARS_AGO);

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ id: account.keycloakId }),
      {
        username: anonymizedAccount.email,
        email: anonymizedAccount.email,
        firstName: anonymizedAccount.firstname,
        lastName: anonymizedAccount.lastname,
        enabled: false,
        emailVerified: false,
      },
    );
  });

  test("does not anonymize an enabled account", async () => {
    const { update } = mockKeycloakAdmin();
    const account = await createAccountHelper();

    const { anonymizedAccounts, failedAccounts } = await anonymizeAccounts({
      accountIds: [account.id],
    });

    expect(anonymizedAccounts).toEqual([]);
    expect(failedAccounts.map((f) => f.accountId)).toEqual([account.id]);
    expect(update).not.toHaveBeenCalled();
    expect((await getAccount(account.id)).email).toBe(account.email);
  });

  test("does not anonymize an already anonymized account twice", async () => {
    const { update } = mockKeycloakAdmin();
    const account = await createAccountHelper({
      disabledAt: TWO_YEARS_AGO,
      anonymizedAt: new Date(),
    });

    const { anonymizedAccounts, failedAccounts } = await anonymizeAccounts({
      accountIds: [account.id],
    });

    expect(anonymizedAccounts).toEqual([]);
    expect(failedAccounts.map((f) => f.accountId)).toEqual([account.id]);
    expect(update).not.toHaveBeenCalled();
  });

  test("reports an unknown account id as failed", async () => {
    mockKeycloakAdmin();
    const unknownAccountId = "00000000-0000-0000-0000-000000000000";

    const { anonymizedAccounts, failedAccounts } = await anonymizeAccounts({
      accountIds: [unknownAccountId],
    });

    expect(anonymizedAccounts).toEqual([]);
    expect(failedAccounts.map((f) => f.accountId)).toEqual([unknownAccountId]);
  });

  test("keeps processing the other accounts and leaves the DB untouched when Keycloak fails", async () => {
    const failingAccount = await createAccountHelper({
      disabledAt: TWO_YEARS_AGO,
    });
    const otherAccount = await createAccountHelper({
      disabledAt: TWO_YEARS_AGO,
    });
    mockKeycloakAdmin({
      update: vi
        .fn()
        .mockImplementation(({ id }: { id: string }) =>
          id === failingAccount.keycloakId
            ? Promise.reject(new Error("Keycloak error"))
            : Promise.resolve(undefined),
        ),
    });

    const { anonymizedAccounts, failedAccounts } = await anonymizeAccounts({
      accountIds: [failingAccount.id, otherAccount.id],
    });

    expect(anonymizedAccounts.map((a) => a.id)).toEqual([otherAccount.id]);
    expect(failedAccounts.map((f) => f.accountId)).toEqual([failingAccount.id]);

    const untouchedAccount = await getAccount(failingAccount.id);
    expect(untouchedAccount.email).toBe(failingAccount.email);
    expect(untouchedAccount.anonymizedAt).toBeNull();
  });

  test("anonymizes the business account when the Keycloak user no longer exists", async () => {
    const { update } = mockKeycloakAdmin({
      findOne: vi.fn().mockResolvedValue(undefined),
    });
    const account = await createAccountHelper({ disabledAt: TWO_YEARS_AGO });

    const { anonymizedAccounts } = await anonymizeAccounts({
      accountIds: [account.id],
    });

    expect(anonymizedAccounts.map((a) => a.id)).toEqual([account.id]);
    expect(update).not.toHaveBeenCalled();
    expect((await getAccount(account.id)).email).toMatch(
      ANONYMIZED_EMAIL_REGEX,
    );
  });
});
