import { subYears } from "date-fns";

import { anonymizeAccounts } from "@/modules/account/features/anonymizeAccounts";
import * as getKeycloakAdminModule from "@/modules/shared/auth/getKeycloakAdmin";
import * as fileService from "@/modules/shared/file/file.service";
import { prismaClient } from "@/prisma/client";
import { createAccountHelper } from "@/test/helpers/entities/create-account-helper";
import { createFileHelper } from "@/test/helpers/entities/create-file-helper";
import {
  attachCollaborateurAccountToMaisonMereAAP,
  createMaisonMereAapHelper,
} from "@/test/helpers/entities/create-maison-mere-aap-helper";
import { createMaisonMereAapLegalInformationDocumentsHelper } from "@/test/helpers/entities/create-maison-mere-aap-legal-information-documents-helper";
import { createOrganismHelper } from "@/test/helpers/entities/create-organism-helper";

const TWO_YEARS_AGO = subYears(new Date(), 2);
const TOKEN = "[0-9a-f-]{36}";

const anonymizedValue = (prefix: string) =>
  expect.stringMatching(new RegExp(`^${prefix}-anonymise-${TOKEN}$`));

const anonymizedEmail = (prefix: string) =>
  expect.stringMatching(
    new RegExp(`^${prefix}-anonymise-${TOKEN}@anonymise\\.invalid$`),
  );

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

const anonymizeGestionnaire = async (gestionnaireAccountId: string) => {
  await disableAccount(gestionnaireAccountId);
  await anonymizeAccounts({ accountIds: [gestionnaireAccountId] });
};

const createMaisonMereAAPWithOrganism = async () => {
  const organism = await createOrganismHelper({
    contactAdministrativePhone: "0102030405",
    website: "https://example.com",
    llToEarth: "(4201234.5, 168123.4, 4780123.6)",
  });
  const maisonMereAAP = await prismaClient.maisonMereAAP.update({
    where: { id: organism.maisonMereAAPId! },
    data: {
      phone: "0102030405",
      siteWeb: "https://example.com",
      managerFirstname: "Jeanne",
      managerLastname: "Dupont",
    },
  });
  return { maisonMereAAP, organism };
};

const createLegalInformationDocumentsWithFiles = async (
  maisonMereAAPId: string,
) => {
  const files = await Promise.all([1, 2, 3, 4].map(() => createFileHelper()));
  await createMaisonMereAapLegalInformationDocumentsHelper({
    maisonMereAAPId,
    attestationURSSAFFileId: files[0].id,
    justificatifIdentiteDirigeantFileId: files[1].id,
    lettreDeDelegationFileId: files[2].id,
    justificatifIdentiteDelegataireFileId: files[3].id,
  });
  return files;
};

describe("anonymizeMaisonMereAAPOfGestionnaire", () => {
  const deleteFileOrThrow = () => vi.mocked(fileService.deleteFileOrThrow);

  beforeEach(() => {
    mockKeycloakAdmin();
    vi.spyOn(fileService, "deleteFileOrThrow").mockResolvedValue(undefined);
  });

  test("anonymizes the maison mère AAP of an anonymized gestionnaire", async () => {
    const { maisonMereAAP } = await createMaisonMereAAPWithOrganism();

    await anonymizeGestionnaire(maisonMereAAP.gestionnaireAccountId);

    expect(
      await prismaClient.maisonMereAAP.findUniqueOrThrow({
        where: { id: maisonMereAAP.id },
      }),
    ).toEqual(
      expect.objectContaining({
        siret: anonymizedValue("siret"),
        raisonSociale: anonymizedValue("raison-sociale"),
        managerFirstname: anonymizedValue("prenom-dirigeant"),
        managerLastname: anonymizedValue("nom-dirigeant"),
        siteWeb: null,
        phone: null,
        isActive: maisonMereAAP.isActive,
        anonymizedAt: expect.any(Date),
      }),
    );
  });

  test("deletes the legal information documents of the maison mère AAP without changing its legal validation status", async () => {
    const { maisonMereAAP } = await createMaisonMereAAPWithOrganism();
    await prismaClient.maisonMereAAP.update({
      where: { id: maisonMereAAP.id },
      data: {
        statutValidationInformationsJuridiquesMaisonMereAAP:
          "EN_ATTENTE_DE_VERIFICATION",
      },
    });
    await createMaisonMereAapLegalInformationDocumentsHelper({
      maisonMereAAPId: maisonMereAAP.id,
      siret: "12345678901234",
      raisonSociale: "Ma structure",
      gestionnaireFirstname: "Paul",
      gestionnaireLastname: "Martin",
      gestionnaireEmail: "paul.martin@example.com",
      phone: "0102030405",
    });

    await anonymizeGestionnaire(maisonMereAAP.gestionnaireAccountId);

    expect(
      await prismaClient.maisonMereAAPLegalInformationDocuments.findUnique({
        where: { maisonMereAAPId: maisonMereAAP.id },
      }),
    ).toBeNull();
    expect(
      (
        await prismaClient.maisonMereAAP.findUniqueOrThrow({
          where: { id: maisonMereAAP.id },
        })
      ).statutValidationInformationsJuridiquesMaisonMereAAP,
    ).toBe("EN_ATTENTE_DE_VERIFICATION");
  });

  test("anonymizes the comments of the legal information decisions", async () => {
    const { maisonMereAAP } = await createMaisonMereAAPWithOrganism();
    await prismaClient.maisonMereAAPLegalInformationDocumentsDecision.create({
      data: {
        maisonMereAAPId: maisonMereAAP.id,
        decision: "DEMANDE_DE_PRECISION",
        internalComment: "Commentaire interne",
        aapComment: "Commentaire AAP",
      },
    });

    await anonymizeGestionnaire(maisonMereAAP.gestionnaireAccountId);

    expect(
      await prismaClient.maisonMereAAPLegalInformationDocumentsDecision.findFirstOrThrow(
        { where: { maisonMereAAPId: maisonMereAAP.id } },
      ),
    ).toEqual(
      expect.objectContaining({
        internalComment: anonymizedValue("commentaire-interne"),
        aapComment: anonymizedValue("commentaire-aap"),
      }),
    );
  });

  test("anonymizes the organisms of the maison mère AAP", async () => {
    const { maisonMereAAP, organism } = await createMaisonMereAAPWithOrganism();

    await anonymizeGestionnaire(maisonMereAAP.gestionnaireAccountId);

    expect(
      await prismaClient.organism.findUniqueOrThrow({
        where: { id: organism.id },
      }),
    ).toEqual(
      expect.objectContaining({
        label: anonymizedValue("label"),
        nomPublic: anonymizedValue("nom-public"),
        siret: anonymizedValue("siret"),
        contactAdministrativeEmail: anonymizedEmail(
          "contact-administratif-email",
        ),
        contactAdministrativePhone: null,
        emailContact: anonymizedEmail("email-contact"),
        telephone: null,
        website: null,
        siteInternet: null,
        llToEarth: null,
        adresseNumeroEtNomDeRue: null,
        adresseInformationsComplementaires: null,
        adresseCodePostal: null,
        adresseVille: null,
        anonymizedAt: expect.any(Date),
      }),
    );
  });

  test("anonymizes the maison mère AAP even if a collaborator account is still active", async () => {
    const { maisonMereAAP } = await createMaisonMereAAPWithOrganism();
    const collaborateur = await createAccountHelper();
    await attachCollaborateurAccountToMaisonMereAAP({
      maisonMereAAPId: maisonMereAAP.id,
      collaborateurAccountId: collaborateur.id,
    });

    await anonymizeGestionnaire(maisonMereAAP.gestionnaireAccountId);

    expect(
      (
        await prismaClient.maisonMereAAP.findUniqueOrThrow({
          where: { id: maisonMereAAP.id },
        })
      ).anonymizedAt,
    ).not.toBeNull();
  });

  test("does not anonymize a maison mère AAP when a collaborator account is anonymized", async () => {
    const maisonMereAAP = await createMaisonMereAapHelper();
    const collaborateur = await createAccountHelper();
    await attachCollaborateurAccountToMaisonMereAAP({
      maisonMereAAPId: maisonMereAAP.id,
      collaborateurAccountId: collaborateur.id,
    });

    await anonymizeGestionnaire(collaborateur.id);

    expect(
      await prismaClient.maisonMereAAP.findUniqueOrThrow({
        where: { id: maisonMereAAP.id },
      }),
    ).toEqual(
      expect.objectContaining({
        raisonSociale: maisonMereAAP.raisonSociale,
        anonymizedAt: null,
      }),
    );
  });

  test("does not anonymize an already anonymized maison mère AAP again", async () => {
    const anonymizedAt = subYears(new Date(), 1);
    const maisonMereAAP = await createMaisonMereAapHelper({ anonymizedAt });

    await anonymizeGestionnaire(maisonMereAAP.gestionnaireAccountId);

    expect(
      await prismaClient.maisonMereAAP.findUniqueOrThrow({
        where: { id: maisonMereAAP.id },
      }),
    ).toEqual(
      expect.objectContaining({
        raisonSociale: maisonMereAAP.raisonSociale,
        anonymizedAt,
      }),
    );
  });

  test("leaves the other maisons mères AAP and their organisms untouched", async () => {
    const { maisonMereAAP } = await createMaisonMereAAPWithOrganism();
    const other = await createMaisonMereAAPWithOrganism();

    await anonymizeGestionnaire(maisonMereAAP.gestionnaireAccountId);

    expect(
      await prismaClient.maisonMereAAP.findUniqueOrThrow({
        where: { id: other.maisonMereAAP.id },
      }),
    ).toEqual(
      expect.objectContaining({
        raisonSociale: other.maisonMereAAP.raisonSociale,
        anonymizedAt: null,
      }),
    );
    expect(
      await prismaClient.organism.findUniqueOrThrow({
        where: { id: other.organism.id },
      }),
    ).toEqual(
      expect.objectContaining({
        label: other.organism.label,
        anonymizedAt: null,
      }),
    );
  });
  test("deletes the legal information document files from S3 and the documents and file rows from the DB", async () => {
    const { maisonMereAAP } = await createMaisonMereAAPWithOrganism();
    const files = await createLegalInformationDocumentsWithFiles(
      maisonMereAAP.id,
    );

    await anonymizeGestionnaire(maisonMereAAP.gestionnaireAccountId);

    expect(
      deleteFileOrThrow()
        .mock.calls.map(([path]: [string]) => path)
        .sort(),
    ).toEqual(files.map((file) => file.path).sort());
    expect(
      await prismaClient.maisonMereAAPLegalInformationDocuments.findUnique({
        where: { maisonMereAAPId: maisonMereAAP.id },
      }),
    ).toBeNull();
    expect(
      await prismaClient.file.count({
        where: { id: { in: files.map((file) => file.id) } },
      }),
    ).toBe(0);
  });

  test("leaves the account, the maison mère AAP and its legal information documents untouched when a file cannot be deleted from S3", async () => {
    const { maisonMereAAP } = await createMaisonMereAAPWithOrganism();
    const files = await createLegalInformationDocumentsWithFiles(
      maisonMereAAP.id,
    );
    deleteFileOrThrow().mockRejectedValueOnce(new Error("S3 error"));
    await disableAccount(maisonMereAAP.gestionnaireAccountId);

    const { anonymizedAccounts, failedAccounts } = await anonymizeAccounts({
      accountIds: [maisonMereAAP.gestionnaireAccountId],
    });

    expect(anonymizedAccounts).toEqual([]);
    expect(failedAccounts.map((f) => f.accountId)).toEqual([
      maisonMereAAP.gestionnaireAccountId,
    ]);
    expect(
      (
        await prismaClient.account.findUniqueOrThrow({
          where: { id: maisonMereAAP.gestionnaireAccountId },
        })
      ).anonymizedAt,
    ).toBeNull();
    expect(
      (
        await prismaClient.maisonMereAAP.findUniqueOrThrow({
          where: { id: maisonMereAAP.id },
        })
      ).anonymizedAt,
    ).toBeNull();
    expect(
      await prismaClient.maisonMereAAPLegalInformationDocuments.findUnique({
        where: { maisonMereAAPId: maisonMereAAP.id },
      }),
    ).not.toBeNull();
    expect(
      await prismaClient.file.count({
        where: { id: { in: files.map((file) => file.id) } },
      }),
    ).toBe(files.length);
  });

  test("does not delete any file when the account is not a maison mère AAP gestionnaire", async () => {
    const { maisonMereAAP } = await createMaisonMereAAPWithOrganism();
    await createLegalInformationDocumentsWithFiles(maisonMereAAP.id);
    const collaborateur = await createAccountHelper();
    await attachCollaborateurAccountToMaisonMereAAP({
      maisonMereAAPId: maisonMereAAP.id,
      collaborateurAccountId: collaborateur.id,
    });

    await anonymizeGestionnaire(collaborateur.id);

    expect(deleteFileOrThrow()).not.toHaveBeenCalled();
  });
});
