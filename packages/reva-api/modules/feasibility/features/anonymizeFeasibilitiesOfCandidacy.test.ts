import * as fileService from "@/modules/shared/file/file.service";
import { prismaClient } from "@/prisma/client";
import { createFeasibilityDematerializedHelper } from "@/test/helpers/entities/create-feasibility-dematerialized-helper";
import { createFeasibilityUploadedPdfHelper } from "@/test/helpers/entities/create-feasibility-uploaded-pdf-helper";
import { createFileHelper } from "@/test/helpers/entities/create-file-helper";

import { anonymizeFeasibilitiesOfCandidacy } from "./anonymizeFeasibilitiesOfCandidacy";

const deleteFileOrThrow = () => vi.mocked(fileService.deleteFileOrThrow);

const runAnonymization = (candidacyId: string) =>
  prismaClient.$transaction((tx) =>
    anonymizeFeasibilitiesOfCandidacy({ tx, candidacyId }),
  );

const countFiles = (fileIds: string[]) =>
  prismaClient.file.count({ where: { id: { in: fileIds } } });

const createUploadedPdfFeasibilityWithFiles = async () => {
  const [idFile, documentaryProofFile, certificateOfAttendanceFile] =
    await Promise.all([
      createFileHelper(),
      createFileHelper(),
      createFileHelper(),
    ]);
  const decisionFile = await createFileHelper();

  const feasibility = await createFeasibilityUploadedPdfHelper(
    {
      decision: "INCOMPLETE",
      decisionComment: "Il manque la carte d'identité de Jean Dupont",
      decisionFileId: decisionFile.id,
    },
    "DOSSIER_FAISABILITE_INCOMPLET",
  );
  await prismaClient.feasibilityUploadedPdf.update({
    where: { feasibilityId: feasibility.id },
    data: {
      IDFileId: idFile.id,
      documentaryProofFileId: documentaryProofFile.id,
      certificateOfAttendanceFileId: certificateOfAttendanceFile.id,
    },
  });
  await prismaClient.feasibilityDecision.create({
    data: {
      feasibilityId: feasibility.id,
      decision: "INCOMPLETE",
      decisionComment: "Commentaire historique du certificateur",
      decisionSentAt: new Date(),
      decisionFileId: decisionFile.id,
    },
  });

  return {
    feasibility,
    files: [
      { id: feasibility.feasibilityUploadedPdf!.feasibilityFileId },
      idFile,
      documentaryProofFile,
      certificateOfAttendanceFile,
      decisionFile,
    ],
  };
};

const createDematerializedFeasibilityWithFiles = async () => {
  const [swornStatementFile, dffFile, idCardFile, additionalFile] =
    await Promise.all([
      createFileHelper(),
      createFileHelper(),
      createFileHelper(),
      createFileHelper(),
    ]);

  const feasibility = await createFeasibilityDematerializedHelper({
    decision: "REJECTED",
    decisionComment: "Avis du certificateur sur Jean Dupont",
  });
  const dffId = feasibility.dematerializedFeasibilityFile!.id;

  const competenceBloc = await prismaClient.certificationCompetenceBloc.create({
    data: {
      certificationId: feasibility.candidacy.certificationId!,
      label: "Bloc 1",
    },
  });

  await prismaClient.dematerializedFeasibilityFile.update({
    where: { id: dffId },
    data: {
      swornStatementFileId: swornStatementFile.id,
      feasibilityFileId: dffFile.id,
      aapDecision: "UNFAVORABLE",
      aapDecisionComment: "Avis de l'AAP sur Jean Dupont",
      prerequisitesComment: "Commentaire sur les prérequis",
      candidateDecisionComment: "Je conteste cet avis",
      complementExperienceParcoursVise: "Complément d'expérience",
      option: "Option A",
      attachments: {
        create: [
          { fileId: idCardFile.id, type: "ID_CARD" },
          { fileId: additionalFile.id, type: "ADDITIONAL" },
        ],
      },
      dffCertificationCompetenceBlocs: {
        create: {
          certificationCompetenceBlocId: competenceBloc.id,
          text: "Commentaire sur le bloc de compétences",
          complete: true,
        },
      },
    },
  });

  return {
    feasibility,
    files: [swornStatementFile, dffFile, idCardFile, additionalFile],
  };
};

describe("anonymizeFeasibilitiesOfCandidacy", () => {
  beforeEach(() => {
    vi.spyOn(fileService, "deleteFileOrThrow").mockResolvedValue(undefined);
  });

  test("deletes every file of an uploaded PDF feasibility from S3 and the database, and clears the certifier comments", async () => {
    const { feasibility, files } =
      await createUploadedPdfFeasibilityWithFiles();

    await runAnonymization(feasibility.candidacyId);

    // The decision file shared by the feasibility and its history is deleted once
    expect(deleteFileOrThrow()).toHaveBeenCalledTimes(files.length);
    expect(await countFiles(files.map((file) => file.id))).toBe(0);
    expect(
      await prismaClient.feasibilityUploadedPdf.count({
        where: { feasibilityId: feasibility.id },
      }),
    ).toBe(0);

    const anonymizedFeasibility =
      await prismaClient.feasibility.findUniqueOrThrow({
        where: { id: feasibility.id },
        include: { feasibilityDecisionHistory: true },
      });
    expect(anonymizedFeasibility).toMatchObject({
      decision: "INCOMPLETE",
      decisionComment: null,
      decisionFileId: null,
    });
    expect(anonymizedFeasibility.feasibilityDecisionHistory).toEqual([
      expect.objectContaining({
        decision: "INCOMPLETE",
        decisionComment: null,
        decisionFileId: null,
      }),
    ]);
  });

  test("deletes each S3 object by its path", async () => {
    const file = await createFileHelper({
      path: "candidacies/x/feasibility/y",
    });
    const feasibility = await createFeasibilityUploadedPdfHelper();
    await prismaClient.feasibilityUploadedPdf.update({
      where: { feasibilityId: feasibility.id },
      data: { IDFileId: file.id },
    });

    await runAnonymization(feasibility.candidacyId);

    expect(deleteFileOrThrow()).toHaveBeenCalledWith(
      "candidacies/x/feasibility/y",
    );
  });

  test("deletes the files of a dematerialized feasibility file and clears its free-text comments", async () => {
    const { feasibility, files } =
      await createDematerializedFeasibilityWithFiles();
    const dffId = feasibility.dematerializedFeasibilityFile!.id;

    await runAnonymization(feasibility.candidacyId);

    expect(deleteFileOrThrow()).toHaveBeenCalledTimes(files.length);
    expect(await countFiles(files.map((file) => file.id))).toBe(0);
    expect(
      await prismaClient.dFFAttachment.count({
        where: { dematerializedFeasibilityFileId: dffId },
      }),
    ).toBe(0);

    expect(
      await prismaClient.dematerializedFeasibilityFile.findUniqueOrThrow({
        where: { id: dffId },
        include: { dffCertificationCompetenceBlocs: true },
      }),
    ).toMatchObject({
      swornStatementFileId: null,
      feasibilityFileId: null,
      aapDecision: "UNFAVORABLE",
      aapDecisionComment: null,
      prerequisitesComment: null,
      candidateDecisionComment: "Je conteste cet avis",
      complementExperienceParcoursVise: "Complément d'expérience",
      option: "Option A",
      dffCertificationCompetenceBlocs: [
        expect.objectContaining({ text: null, complete: true }),
      ],
    });
    expect(
      await prismaClient.feasibility.findUniqueOrThrow({
        where: { id: feasibility.id },
      }),
    ).toMatchObject({ decision: "REJECTED", decisionComment: null });
  });

  test("rolls back the database changes when an S3 deletion fails", async () => {
    const { feasibility, files } =
      await createUploadedPdfFeasibilityWithFiles();
    deleteFileOrThrow().mockRejectedValueOnce(new Error("S3 error"));

    await expect(runAnonymization(feasibility.candidacyId)).rejects.toThrow(
      "S3 error",
    );

    expect(await countFiles(files.map((file) => file.id))).toBe(files.length);
    expect(
      await prismaClient.feasibility.findUniqueOrThrow({
        where: { id: feasibility.id },
      }),
    ).toMatchObject({
      decisionComment: "Il manque la carte d'identité de Jean Dupont",
    });
  });

  test("does nothing for a candidacy without feasibility", async () => {
    const { feasibility } = await createUploadedPdfFeasibilityWithFiles();

    await runAnonymization("00000000-0000-0000-0000-000000000000");

    expect(deleteFileOrThrow()).not.toHaveBeenCalled();
    expect(
      await prismaClient.feasibility.findUniqueOrThrow({
        where: { id: feasibility.id },
      }),
    ).toMatchObject({
      decisionComment: "Il manque la carte d'identité de Jean Dupont",
    });
  });
});
