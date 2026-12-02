import { Prisma } from "@prisma/client";

/**
 * Anonymizes the certification authority local accounts (CL) linked to the given account,
 * once none of their accounts is left non-anonymized.
 * The account itself (name, firstname, email) is anonymized by the caller;
 * this covers the contact data of the local account (associated service, email, phone).
 * Must run in the transaction that anonymizes the account.
 */
export const anonymizeCertificationAuthorityLocalAccountsOfAccount = async ({
  tx,
  accountId,
  anonymizationToken,
}: {
  tx: Prisma.TransactionClient;
  accountId: string;
  anonymizationToken: string;
}) =>
  tx.certificationAuthorityLocalAccount.updateMany({
    where: {
      certificationAuthorityLocalAccountOnAccount: {
        some: { accountId },
        every: { account: { anonymizedAt: { not: null } } },
      },
    },
    data: {
      contactFullName: `contact-nom-complet-anonymise-${anonymizationToken}`,
      contactEmail: `contact-email-anonymise-${anonymizationToken}@anonymise.invalid`,
      contactPhone: null,
      updatedAt: new Date(),
    },
  });
