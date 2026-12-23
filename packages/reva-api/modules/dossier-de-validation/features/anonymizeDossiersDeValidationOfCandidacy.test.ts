import * as fileService from "@/modules/shared/file/file.service";
import { prismaClient } from "@/prisma/client";
import { createDossierDeValidationHelper } from "@/test/helpers/entities/create-dossier-de-validation-helper";
import { createFileHelper } from "@/test/helpers/entities/create-file-helper";

import { anonymizeDossiersDeValidationOfCandidacy } from "./anonymizeDossiersDeValidationOfCandidacy";

const ANONYMIZATION_TOKEN = "11111111-1111-1111-1111-111111111111";

const deleteFileOrThrow = () => vi.mocked(fileService.deleteFileOrThrow);

const runAnonymization = (candidacyId: string) =>
  prismaClient.$transaction((tx) =>
    anonymizeDossiersDeValidationOfCandidacy({
      tx,
      candidacyId,
      anonymizationToken: ANONYMIZATION_TOKEN,
    }),
  );

const createDossierDeValidationWithFiles = async () => {
  const dossierDeValidationSentAt = new Date("2020-01-15T10:00:00Z");
  const decisionSentAt = new Date("2020-02-15T10:00:00Z");
  const [otherFile, justificationFile] = await Promise.all([
    createFileHelper({ path: "candidacies/x/dossier_de_validation/other" }),
    createFileHelper({ path: "candidacies/x/amenagement_specifique/y" }),
  ]);

  const dossierDeValidation = await createDossierDeValidationHelper({
    decision: "INCOMPLETE",
    decisionComment: "Merci de corriger le dossier de Jean Dupont",
    dossierDeValidationSentAt,
    decisionSentAt,
  });
  await prismaClient.dossierDeValidationOtherFilesOnFile.create({
    data: {
      dossierDeValidationId: dossierDeValidation.id,
      fileId: otherFile.id,
    },
  });
  await prismaClient.amenagementSpecifique.create({
    data: {
      dossierDeValidationId: dossierDeValidation.id,
      justificationFileId: justificationFile.id,
      justificationDescription: "Situation de handicap de Jean Dupont",
    },
  });
  const dossierDeValidationFile = await prismaClient.file.findUniqueOrThrow({
    where: { id: dossierDeValidation.dossierDeValidationFileId },
  });

  return {
    dossierDeValidation,
    dossierDeValidationFile,
    otherFile,
    justificationFile,
    dossierDeValidationSentAt,
    decisionSentAt,
  };
};

describe("anonymizeDossiersDeValidationOfCandidacy", () => {
  beforeEach(() => {
    vi.spyOn(fileService, "deleteFileOrThrow").mockResolvedValue(undefined);
  });

  test("deletes the optional and justification files, and keeps an anonymized dossier de validation file row", async () => {
    const {
      dossierDeValidation,
      dossierDeValidationFile,
      otherFile,
      justificationFile,
    } = await createDossierDeValidationWithFiles();

    await runAnonymization(dossierDeValidation.candidacyId);

    expect(deleteFileOrThrow()).toHaveBeenCalledTimes(3);
    for (const file of [
      dossierDeValidationFile,
      otherFile,
      justificationFile,
    ]) {
      expect(deleteFileOrThrow()).toHaveBeenCalledWith(file.path);
    }
    expect(
      await prismaClient.file.count({
        where: { id: { in: [otherFile.id, justificationFile.id] } },
      }),
    ).toBe(0);
    expect(
      await prismaClient.file.findUniqueOrThrow({
        where: { id: dossierDeValidationFile.id },
      }),
    ).toMatchObject({
      name: `fichier-anonymise-${ANONYMIZATION_TOKEN}`,
      path: `fichier-supprime-${ANONYMIZATION_TOKEN}`,
    });
  });

  test("clears the correction request and the aménagement justification, and keeps the dates and the decision", async () => {
    const { dossierDeValidation, dossierDeValidationSentAt, decisionSentAt } =
      await createDossierDeValidationWithFiles();

    await runAnonymization(dossierDeValidation.candidacyId);

    expect(
      await prismaClient.dossierDeValidation.findUniqueOrThrow({
        where: { id: dossierDeValidation.id },
        include: {
          dossierDeValidationOtherFiles: true,
          amenagementSpecifique: true,
        },
      }),
    ).toMatchObject({
      decision: "INCOMPLETE",
      decisionComment: null,
      dossierDeValidationSentAt,
      decisionSentAt,
      dossierDeValidationOtherFiles: [],
      amenagementSpecifique: {
        justificationFileId: null,
        justificationDescription: `justification-anonymisee-${ANONYMIZATION_TOKEN}`,
      },
    });
  });

  test("rolls back the database changes when an S3 deletion fails", async () => {
    const { dossierDeValidation, dossierDeValidationFile, otherFile } =
      await createDossierDeValidationWithFiles();
    deleteFileOrThrow().mockRejectedValueOnce(new Error("S3 error"));

    await expect(
      runAnonymization(dossierDeValidation.candidacyId),
    ).rejects.toThrow("S3 error");

    expect(
      await prismaClient.file.count({
        where: { id: { in: [dossierDeValidationFile.id, otherFile.id] } },
      }),
    ).toBe(2);
    expect(
      await prismaClient.dossierDeValidation.findUniqueOrThrow({
        where: { id: dossierDeValidation.id },
      }),
    ).toMatchObject({
      decisionComment: "Merci de corriger le dossier de Jean Dupont",
    });
  });

  test("does nothing for a candidacy without dossier de validation", async () => {
    await createDossierDeValidationWithFiles();

    await runAnonymization("00000000-0000-0000-0000-000000000000");

    expect(deleteFileOrThrow()).not.toHaveBeenCalled();
  });
});
