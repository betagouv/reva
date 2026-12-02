import { Prisma } from "@prisma/client";

/**
 * Anonymizes the certification authorities (GC) linked to the given account,
 * once none of their accounts is left non-anonymized.
 * Free-text fields follow the account anonymization pattern;
 * the website and phone are cleared (a fake URL would be flagged by the dead link monitoring).
 * Must run in the transaction that anonymizes the account.
 */
export const anonymizeCertificationAuthoritiesOfAccount = async ({
  tx,
  accountId,
  anonymizationToken,
}: {
  tx: Prisma.TransactionClient;
  accountId: string;
  anonymizationToken: string;
}) =>
  tx.certificationAuthority.updateMany({
    where: {
      anonymizedAt: null,
      certificationAuthorityOnAccounts: {
        some: { accountId },
        every: { account: { anonymizedAt: { not: null } } },
      },
    },
    data: {
      label: `label-anonymise-${anonymizationToken}`,
      contactFullName: `contact-nom-complet-anonymise-${anonymizationToken}`,
      contactEmail: `contact-email-anonymise-${anonymizationToken}@anonymise.invalid`,
      contactPhone: null,
      websiteUrl: null,
      anonymizedAt: new Date(),
      updatedAt: new Date(),
    },
  });
