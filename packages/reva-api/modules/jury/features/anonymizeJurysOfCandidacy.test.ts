import { subDays } from "date-fns";

import * as fileService from "@/modules/shared/file/file.service";
import { prismaClient } from "@/prisma/client";
import { createFileHelper } from "@/test/helpers/entities/create-file-helper";
import { createJuryHelper } from "@/test/helpers/entities/create-jury-helper";

import { anonymizeJurysOfCandidacy } from "./anonymizeJurysOfCandidacy";

const deleteFileOrThrow = () => vi.mocked(fileService.deleteFileOrThrow);

const runAnonymization = (candidacyId: string) =>
  prismaClient.$transaction((tx) =>
    anonymizeJurysOfCandidacy({ tx, candidacyId }),
  );

const createJuryWithPersonalData = async () => {
  const convocationFile = await createFileHelper({
    path: "candidacies/x/jury/convocation",
  });
  const jury = await createJuryHelper({
    convocationFileId: convocationFile.id,
    dateOfSession: subDays(new Date(), 30),
    timeOfSession: "10h",
    timeSpecified: true,
    addressOfSession: "12 avenue Foch",
    informationOfSession: "Venir avec sa carte d'identité",
    result: "PARTIAL_SUCCESS_OF_FULL_CERTIFICATION",
    dateOfResult: subDays(new Date(), 20),
    informationOfResult: "Jean Dupont a validé un bloc",
    isResultTemporary: false,
  });
  const competenceBloc = await prismaClient.certificationCompetenceBloc.create({
    data: {
      certificationId: jury.candidacy.certificationId!,
      label: "Bloc 1",
    },
  });
  await prismaClient.juryResultByCompetenceBloc.create({
    data: {
      juryId: jury.id,
      competenceBlocId: competenceBloc.id,
      isCompetenceBlocValidated: true,
    },
  });

  return { jury, convocationFile };
};

describe("anonymizeJurysOfCandidacy", () => {
  beforeEach(() => {
    vi.spyOn(fileService, "deleteFileOrThrow").mockResolvedValue(undefined);
  });

  test("deletes the convocation file and clears the free-text fields, keeping the results and dates", async () => {
    const { jury, convocationFile } = await createJuryWithPersonalData();

    await runAnonymization(jury.candidacyId);

    expect(deleteFileOrThrow()).toHaveBeenCalledExactlyOnceWith(
      "candidacies/x/jury/convocation",
    );
    expect(
      await prismaClient.file.count({ where: { id: convocationFile.id } }),
    ).toBe(0);
    expect(
      await prismaClient.jury.findUniqueOrThrow({
        where: { id: jury.id },
        include: { juryResultByCompetenceBlocs: true },
      }),
    ).toMatchObject({
      convocationFileId: null,
      timeOfSession: null,
      addressOfSession: null,
      informationOfSession: null,
      informationOfResult: null,
      dateOfSession: jury.dateOfSession,
      timeSpecified: true,
      result: "PARTIAL_SUCCESS_OF_FULL_CERTIFICATION",
      dateOfResult: jury.dateOfResult,
      isResultTemporary: false,
      juryResultByCompetenceBlocs: [
        expect.objectContaining({ isCompetenceBlocValidated: true }),
      ],
    });
  });

  test("rolls back the database changes when an S3 deletion fails", async () => {
    const { jury, convocationFile } = await createJuryWithPersonalData();
    deleteFileOrThrow().mockRejectedValueOnce(new Error("S3 error"));

    await expect(runAnonymization(jury.candidacyId)).rejects.toThrow(
      "S3 error",
    );

    expect(
      await prismaClient.jury.findUniqueOrThrow({ where: { id: jury.id } }),
    ).toMatchObject({
      convocationFileId: convocationFile.id,
      addressOfSession: "12 avenue Foch",
    });
  });
});
