import { Prisma } from "@prisma/client";

import { deleteOldMaisonMereAAPLegalInformationDocuments } from "./deleteOldMaisonMereAAPLegalInformationDocuments";

/**
 * Anonymizes the maison mère AAP whose gestionnaire is the given account, along with
 * the comments of its legal information decisions and its organisms (lieux d'accueil).
 * Free-text fields follow the account anonymization pattern;
 * phones, websites, addresses and coordinates are cleared.
 * Its pending legal information documents are deleted (files from S3 first, then the rows):
 * like after a validation, the maison mère then has no pending documents.
 * If an S3 deletion fails, the error rolls back the transaction and the anonymization can be retried:
 * deleting a file already absent from S3 succeeds (OOS answers 204).
 * Must run in the transaction that anonymizes the account.
 */
export const anonymizeMaisonMereAAPOfGestionnaire = async ({
  tx,
  gestionnaireAccountId,
  anonymizationToken,
}: {
  tx: Prisma.TransactionClient;
  gestionnaireAccountId: string;
  anonymizationToken: string;
}) => {
  const maisonMereAAP = await tx.maisonMereAAP.findUnique({
    where: { gestionnaireAccountId },
    select: { id: true, anonymizedAt: true },
  });

  if (!maisonMereAAP || maisonMereAAP.anonymizedAt) {
    return;
  }

  const now = new Date();
  const maisonMereAAPId = maisonMereAAP.id;

  const legalInformationDocuments =
    await tx.maisonMereAAPLegalInformationDocuments.findUnique({
      where: { maisonMereAAPId },
      select: { id: true },
    });

  if (legalInformationDocuments) {
    await deleteOldMaisonMereAAPLegalInformationDocuments({
      maisonMereAAPId,
      tx,
    });
  }

  const token = anonymizationToken;
  const managerFirstname = `prenom-dirigeant-anonymise-${token}`;
  const managerLastname = `nom-dirigeant-anonymise-${token}`;
  const siret = `siret-anonymise-${token}`;
  const raisonSociale = `raison-sociale-anonymise-${token}`;

  await tx.maisonMereAAP.update({
    where: { id: maisonMereAAPId },
    data: {
      siret,
      raisonSociale,
      managerFirstname,
      managerLastname,
      siteWeb: null,
      phone: null,
      anonymizedAt: now,
      updatedAt: now,
    },
  });

  await tx.maisonMereAAPLegalInformationDocumentsDecision.updateMany({
    where: { maisonMereAAPId },
    data: {
      internalComment: `commentaire-interne-anonymise-${token}`,
      aapComment: `commentaire-aap-anonymise-${token}`,
    },
  });

  await tx.organism.updateMany({
    where: { maisonMereAAPId, anonymizedAt: null },
    data: {
      label: `label-anonymise-${token}`,
      nomPublic: `nom-public-anonymise-${token}`,
      siret,
      contactAdministrativeEmail: `contact-administratif-email-anonymise-${token}@anonymise.invalid`,
      contactAdministrativePhone: null,
      emailContact: `email-contact-anonymise-${token}@anonymise.invalid`,
      telephone: null,
      website: null,
      siteInternet: null,
      llToEarth: null,
      adresseNumeroEtNomDeRue: null,
      adresseInformationsComplementaires: null,
      adresseCodePostal: null,
      adresseVille: null,
      anonymizedAt: now,
      updatedAt: now,
    },
  });
};
