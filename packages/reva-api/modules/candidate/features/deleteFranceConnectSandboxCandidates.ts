import { logger } from "@/modules/shared/logger/logger";
import { prismaClient } from "@/prisma/client";

import { deleteCandidate } from "./deleteCandidate";
import { FRANCE_CONNECT_SANDBOX_EMAILS } from "./franceConnectSandboxEmails.constant";

// Supprime les comptes sandbox FranceConnect à la fois côté Keycloak (realm
// applicatif) et côté base de données. Chaque suppression est isolée dans son
// propre try/catch afin qu'un échec unitaire ne bloque pas le traitement du
// lot. Renvoie le nombre de suppressions réussies.
export const deleteFranceConnectSandboxCandidates = async ({
  emails,
}: {
  emails: string[];
}): Promise<number> => {
  // On rejette tout email hors liste blanche.
  const allowlist = new Set<string>(FRANCE_CONNECT_SANDBOX_EMAILS);
  const rejected = emails.filter((email) => !allowlist.has(email));
  if (rejected.length > 0) {
    throw new Error(
      `Email(s) hors de la liste sandbox FranceConnect autorisée: ${rejected.join(", ")}`,
    );
  }

  if (!process.env.KEYCLOAK_APP_REALM) {
    throw new Error('"KEYCLOAK_APP_REALM" env var is missing');
  }

  const candidates = await prismaClient.candidate.findMany({
    where: { email: { in: emails } },
  });

  let successCount = 0;

  for (const candidate of candidates) {
    try {
      await deleteCandidate(candidate);

      successCount += 1;
      logger.info(
        { candidateId: candidate.id, email: candidate.email },
        "Compte sandbox FranceConnect supprimé (Keycloak + base de données)",
      );
    } catch (error) {
      logger.error(
        {
          candidateId: candidate.id,
          email: candidate.email,
          err: error,
        },
        "Échec de la suppression du compte sandbox FranceConnect",
      );
    }
  }

  return successCount;
};
