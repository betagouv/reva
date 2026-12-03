import { Prisma } from "@prisma/client";

/**
 * Anonymizes the maison mère AAP whose gestionnaire is the given account, along with
 * its legal information documents, the comments of its legal information decisions
 * and its organisms (lieux d'accueil).
 * Free-text fields follow the account anonymization pattern;
 * phones, websites, addresses and coordinates are cleared.
 * The legal information document files are left untouched for now.
 * Must run in the transaction that anonymizes the account.
 */
export const anonymizeMaisonMereAAPOfGestionnaire = async ({
  tx,
  accountId,
  anonymizationToken,
}: {
  tx: Prisma.TransactionClient;
  accountId: string;
  anonymizationToken: string;
}) => {
  const maisonMereAAP = await tx.maisonMereAAP.findUnique({
    where: { gestionnaireAccountId: accountId },
    select: { id: true, anonymizedAt: true },
  });

  if (!maisonMereAAP || maisonMereAAP.anonymizedAt) {
    return;
  }

  const now = new Date();
  const maisonMereAAPId = maisonMereAAP.id;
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

  await tx.maisonMereAAPLegalInformationDocuments.updateMany({
    where: { maisonMereAAPId },
    data: {
      siret,
      raisonSociale,
      managerFirstname,
      managerLastname,
      gestionnaireFirstname: `prenom-gestionnaire-anonymise-${token}`,
      gestionnaireLastname: `nom-gestionnaire-anonymise-${token}`,
      gestionnaireEmail: `email-gestionnaire-anonymise-${token}@anonymise.invalid`,
      phone: null,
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
