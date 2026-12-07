import { Prisma } from "@prisma/client";

/**
 * Anonymizes the commanditaire VAE collective (porteur de projet) whose gestionnaire is the given account,
 * along with its cohortes.
 * Must run in the transaction that anonymizes the account.
 */
export const anonymizeCommanditaireVaeCollectiveOfGestionnaire = async ({
  tx,
  gestionnaireAccountId,
  anonymizationToken,
}: {
  tx: Prisma.TransactionClient;
  gestionnaireAccountId: string;
  anonymizationToken: string;
}) => {
  const now = new Date();

  await tx.commanditaireVaeCollective.updateMany({
    where: { gestionnaireAccountId, anonymizedAt: null },
    data: {
      raisonSociale: `raison-sociale-anonymise-${anonymizationToken}`,
      anonymizedAt: now,
      updatedAt: now,
    },
  });

  await tx.cohorteVaeCollective.updateMany({
    where: {
      commanditaireVaeCollective: { gestionnaireAccountId },
      anonymizedAt: null,
    },
    data: {
      nom: `nom-anonymise-${anonymizationToken}`,
      anonymizedAt: now,
      updatedAt: now,
    },
  });
};
