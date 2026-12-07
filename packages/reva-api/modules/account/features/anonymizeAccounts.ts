import { randomUUID } from "crypto";

import { chunk, uniq } from "lodash";

import { anonymizeCertificationAuthoritiesOfAccount } from "@/modules/certification-authority/features/anonymizeCertificationAuthoritiesOfAccount";
import { anonymizeCertificationAuthorityLocalAccountsOfAccount } from "@/modules/certification-authority/features/anonymizeCertificationAuthorityLocalAccountsOfAccount";
import { anonymizeMaisonMereAAPOfGestionnaire } from "@/modules/organism/features/anonymizeMaisonMereAAPOfGestionnaire";
import { getKeycloakAdmin } from "@/modules/shared/auth/getKeycloakAdmin";
import { logger } from "@/modules/shared/logger/logger";
import { anonymizeCommanditaireVaeCollectiveOfGestionnaire } from "@/modules/vae-collective/features/anonymizeCommanditaireVaeCollectiveOfGestionnaire";
import { prismaClient } from "@/prisma/client";

import { Account } from "../account.types";

// Each chunk gets a fresh Keycloak admin client so its access token never expires mid-run
const CHUNK_SIZE = 20;

type KeycloakAdmin = Awaited<ReturnType<typeof getKeycloakAdmin>>;

type FailedAccount = { accountId: string; error: Error };

const toError = (error: unknown) =>
  error instanceof Error ? error : new Error(String(error));

type AnonymizedIdentity = {
  email: string;
  firstname: string;
  lastname: string;
};

/**
 * Built from a random token so it cannot be linked back to the account (unlike a hash of its id).
 * The email is unique enough for the email unique constraint
 * and undeliverable (".invalid" is a reserved TLD).
 */
const getAnonymizedIdentity = (token: string): AnonymizedIdentity => ({
  email: `email-anonymise-${token}@anonymise.invalid`,
  firstname: `prenom-anonymise-${token}`,
  lastname: `nom-anonymise-${token}`,
});

/**
 * Overwrites the Keycloak user's personal data and keeps it disabled.
 * A Keycloak user that no longer exists holds no personal data, so it is only logged.
 */
const anonymizeKeycloakUser = async (
  keycloakAdmin: KeycloakAdmin,
  account: Account,
  anonymizedIdentity: AnonymizedIdentity,
) => {
  const realm = process.env.KEYCLOAK_ADMIN_REALM_REVA;

  const keycloakUser = await keycloakAdmin.users.findOne({
    id: account.keycloakId,
    realm,
  });

  if (!keycloakUser) {
    logger.warn(
      { accountId: account.id, keycloakId: account.keycloakId },
      "Compte utilisateur keycloak non trouvé, seul le compte métier est anonymisé",
    );
    return;
  }

  await keycloakAdmin.users.update(
    { id: account.keycloakId, realm },
    {
      username: anonymizedIdentity.email,
      email: anonymizedIdentity.email,
      firstName: anonymizedIdentity.firstname,
      lastName: anonymizedIdentity.lastname,
      enabled: false,
      emailVerified: false,
    },
  );
};

/**
 * Anonymizes a disabled account in Keycloak first, then in the business DB
 * along with the data linked to it (certification authority, certification authority local account,
 * maison mère AAP or commanditaire VAE collective of which it is the gestionnaire).
 */
const anonymizeAccount = async (
  keycloakAdmin: KeycloakAdmin,
  accountId: string,
  account: Account | undefined,
): Promise<Account> => {
  if (!account) {
    throw new Error(`Compte utilisateur pour l'id ${accountId} non trouvé`);
  }

  if (!account.disabledAt) {
    throw new Error(
      `Compte utilisateur pour l'id ${accountId} n'est pas désactivé`,
    );
  }

  if (account.anonymizedAt) {
    throw new Error(
      `Compte utilisateur pour l'id ${accountId} est déjà anonymisé`,
    );
  }

  const anonymizationToken = randomUUID();
  const anonymizedIdentity = getAnonymizedIdentity(anonymizationToken);

  await anonymizeKeycloakUser(keycloakAdmin, account, anonymizedIdentity);

  return prismaClient.$transaction(async (tx) => {
    const anonymizedAccount = await tx.account.update({
      where: { id: account.id },
      data: {
        ...anonymizedIdentity,
        anonymizedAt: new Date(),
      },
    });

    await anonymizeCertificationAuthoritiesOfAccount({
      tx,
      accountId: account.id,
      anonymizationToken,
    });

    await anonymizeCertificationAuthorityLocalAccountsOfAccount({
      tx,
      accountId: account.id,
      anonymizationToken,
    });

    await anonymizeMaisonMereAAPOfGestionnaire({
      tx,
      gestionnaireAccountId: account.id,
      anonymizationToken,
    });

    await anonymizeCommanditaireVaeCollectiveOfGestionnaire({
      tx,
      gestionnaireAccountId: account.id,
      anonymizationToken,
    });

    return anonymizedAccount;
  });
};

/**
 * Anonymizes the given disabled accounts in Keycloak and in the business DB, by chunks of 20.
 * An account that cannot be anonymized is logged and skipped; the others are still processed.
 */
export const anonymizeAccounts = async ({
  accountIds,
}: {
  accountIds: string[];
}): Promise<{
  anonymizedAccounts: Account[];
  failedAccounts: FailedAccount[];
}> => {
  const anonymizedAccounts: Account[] = [];
  const failedAccounts: FailedAccount[] = [];

  for (const accountIdsChunk of chunk(uniq(accountIds), CHUNK_SIZE)) {
    const accounts = await prismaClient.account.findMany({
      where: { id: { in: accountIdsChunk } },
    });
    const keycloakAdmin = await getKeycloakAdmin();

    for (const accountId of accountIdsChunk) {
      try {
        anonymizedAccounts.push(
          await anonymizeAccount(
            keycloakAdmin,
            accountId,
            accounts.find((a) => a.id === accountId),
          ),
        );
      } catch (e) {
        const error = toError(e);
        logger.warn(
          { accountId, error: error.message },
          "Impossible d'anonymiser le compte utilisateur",
        );
        failedAccounts.push({ accountId, error });
      }
    }
  }

  return { anonymizedAccounts, failedAccounts };
};
