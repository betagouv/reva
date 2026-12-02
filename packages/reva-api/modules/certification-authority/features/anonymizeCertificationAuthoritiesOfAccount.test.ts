import { subYears } from "date-fns";

import { anonymizeAccounts } from "@/modules/account/features/anonymizeAccounts";
import * as getKeycloakAdminModule from "@/modules/shared/auth/getKeycloakAdmin";
import { prismaClient } from "@/prisma/client";
import { createCertificationAuthorityHelper } from "@/test/helpers/entities/create-certification-authority-helper";
import { createCertificationAuthorityOnAccountHelper } from "@/test/helpers/entities/create-certification-authority-on-account-helper";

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

const getCertificationAuthority = (certificationAuthorityId: string) =>
  prismaClient.certificationAuthority.findUniqueOrThrow({
    where: { id: certificationAuthorityId },
  });

describe("anonymizeCertificationAuthoritiesOfAccount", () => {
  beforeEach(() => {
    mockKeycloakAdmin();
  });

  test("anonymizes the certification authority of an anonymized account", async () => {
    const certificationAuthority = await createCertificationAuthorityHelper({
      contactPhone: "0102030405",
      websiteUrl: "https://example.com",
    });
    await disableAccount(certificationAuthority.account.id);

    await anonymizeAccounts({
      accountIds: [certificationAuthority.account.id],
    });

    const anonymizedCertificationAuthority = await getCertificationAuthority(
      certificationAuthority.id,
    );
    expect(anonymizedCertificationAuthority.label).toMatch(
      new RegExp(`^label-anonymise-${UUID_PATTERN}$`),
    );
    expect(anonymizedCertificationAuthority.contactFullName).toMatch(
      new RegExp(`^contact-nom-complet-anonymise-${UUID_PATTERN}$`),
    );
    expect(anonymizedCertificationAuthority.contactEmail).toMatch(
      new RegExp(
        `^contact-email-anonymise-${UUID_PATTERN}@anonymise\\.invalid$`,
      ),
    );
    expect(anonymizedCertificationAuthority.contactPhone).toBeNull();
    expect(anonymizedCertificationAuthority.websiteUrl).toBeNull();
    expect(anonymizedCertificationAuthority.anonymizedAt).not.toBeNull();
  });

  test("does not anonymize a certification authority that still has a non-anonymized account", async () => {
    const certificationAuthority = await createCertificationAuthorityHelper();
    await createCertificationAuthorityOnAccountHelper({
      certificationAuthorityId: certificationAuthority.id,
    });
    await disableAccount(certificationAuthority.account.id);

    await anonymizeAccounts({
      accountIds: [certificationAuthority.account.id],
    });

    expect(await getCertificationAuthority(certificationAuthority.id)).toEqual(
      expect.objectContaining({
        label: certificationAuthority.label,
        contactFullName: certificationAuthority.contactFullName,
        contactEmail: certificationAuthority.contactEmail,
        anonymizedAt: null,
      }),
    );
  });

  test("does not anonymize an already anonymized certification authority again", async () => {
    const anonymizedAt = subYears(new Date(), 1);
    const certificationAuthority = await createCertificationAuthorityHelper({
      anonymizedAt,
    });
    await disableAccount(certificationAuthority.account.id);

    await anonymizeAccounts({
      accountIds: [certificationAuthority.account.id],
    });

    expect(await getCertificationAuthority(certificationAuthority.id)).toEqual(
      expect.objectContaining({
        label: certificationAuthority.label,
        anonymizedAt,
      }),
    );
  });

  test("anonymizes the certification authority once its last account is anonymized", async () => {
    const certificationAuthority = await createCertificationAuthorityHelper();
    const { account: secondAccount } =
      await createCertificationAuthorityOnAccountHelper({
        certificationAuthorityId: certificationAuthority.id,
      });
    await disableAccount(certificationAuthority.account.id);
    await disableAccount(secondAccount.id);

    await anonymizeAccounts({
      accountIds: [certificationAuthority.account.id, secondAccount.id],
    });

    expect(
      (await getCertificationAuthority(certificationAuthority.id)).label,
    ).toMatch(/^label-anonymise-/);
  });

  test("leaves the other certification authorities untouched", async () => {
    const anonymizedCertificationAuthority =
      await createCertificationAuthorityHelper();
    const otherCertificationAuthority =
      await createCertificationAuthorityHelper();
    await disableAccount(anonymizedCertificationAuthority.account.id);

    await anonymizeAccounts({
      accountIds: [anonymizedCertificationAuthority.account.id],
    });

    expect(
      (await getCertificationAuthority(otherCertificationAuthority.id)).label,
    ).toBe(otherCertificationAuthority.label);
  });
});
