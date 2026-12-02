import { subYears } from "date-fns";

import { anonymizeAccounts } from "@/modules/account/features/anonymizeAccounts";
import * as getKeycloakAdminModule from "@/modules/shared/auth/getKeycloakAdmin";
import { prismaClient } from "@/prisma/client";
import { createAccountHelper } from "@/test/helpers/entities/create-account-helper";
import { createCertificationAuthorityLocalAccountHelper } from "@/test/helpers/entities/create-certification-authority-local-account-helper";

const TWO_YEARS_AGO = subYears(new Date(), 2);
const UUID_PATTERN = "[0-9a-f-]{36}";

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

const disableAccount = (accountId: string) =>
  prismaClient.account.update({
    where: { id: accountId },
    data: { disabledAt: TWO_YEARS_AGO },
  });

const getLocalAccount = (localAccountId: string) =>
  prismaClient.certificationAuthorityLocalAccount.findUniqueOrThrow({
    where: { id: localAccountId },
  });

const createLocalAccount = () =>
  createCertificationAuthorityLocalAccountHelper({
    contactFullName: "Service des examens",
    contactEmail: "service.examens@example.com",
    contactPhone: "0102030405",
  });

describe("anonymizeCertificationAuthorityLocalAccountsOfAccount", () => {
  beforeEach(() => {
    mockKeycloakAdmin();
  });

  test("anonymizes the local account and its account", async () => {
    const localAccount = await createLocalAccount();
    await disableAccount(localAccount.account.id);

    await anonymizeAccounts({ accountIds: [localAccount.account.id] });

    const anonymizedLocalAccount = await getLocalAccount(localAccount.id);
    expect(anonymizedLocalAccount.contactFullName).toMatch(
      new RegExp(`^contact-nom-complet-anonymise-${UUID_PATTERN}$`),
    );
    expect(anonymizedLocalAccount.contactEmail).toMatch(
      new RegExp(
        `^contact-email-anonymise-${UUID_PATTERN}@anonymise\\.invalid$`,
      ),
    );
    expect(anonymizedLocalAccount.contactPhone).toBeNull();

    const anonymizedAccount = await prismaClient.account.findUniqueOrThrow({
      where: { id: localAccount.account.id },
    });
    expect(anonymizedAccount.firstname).toMatch(/^prenom-anonymise-/);
    expect(anonymizedAccount.lastname).toMatch(/^nom-anonymise-/);
    expect(anonymizedAccount.email).toMatch(/^email-anonymise-/);
  });

  test("does not anonymize a local account that still has a non-anonymized account", async () => {
    const localAccount = await createLocalAccount();
    const otherAccount = await createAccountHelper();
    await prismaClient.certificationAuthorityLocalAccountOnAccount.create({
      data: {
        accountId: otherAccount.id,
        certificationAuthorityLocalAccountId: localAccount.id,
      },
    });
    await disableAccount(localAccount.account.id);

    await anonymizeAccounts({ accountIds: [localAccount.account.id] });

    expect(await getLocalAccount(localAccount.id)).toEqual(
      expect.objectContaining({
        contactFullName: localAccount.contactFullName,
        contactEmail: localAccount.contactEmail,
        contactPhone: localAccount.contactPhone,
      }),
    );
  });

  test("leaves the other local accounts and the parent certification authority untouched", async () => {
    const anonymizedLocalAccount = await createLocalAccount();
    const otherLocalAccount = await createLocalAccount();
    await disableAccount(anonymizedLocalAccount.account.id);

    await anonymizeAccounts({
      accountIds: [anonymizedLocalAccount.account.id],
    });

    expect(await getLocalAccount(otherLocalAccount.id)).toEqual(
      expect.objectContaining({
        contactFullName: otherLocalAccount.contactFullName,
        contactEmail: otherLocalAccount.contactEmail,
      }),
    );
    expect(
      (
        await prismaClient.certificationAuthority.findUniqueOrThrow({
          where: { id: anonymizedLocalAccount.certificationAuthorityId },
        })
      ).label,
    ).toBe(anonymizedLocalAccount.certificationAuthority.label);
  });
});
