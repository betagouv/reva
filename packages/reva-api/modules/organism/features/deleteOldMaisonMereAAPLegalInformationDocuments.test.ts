import * as fileService from "@/modules/shared/file/file.service";
import { prismaClient } from "@/prisma/client";
import { createFileHelper } from "@/test/helpers/entities/create-file-helper";
import { createMaisonMereAapHelper } from "@/test/helpers/entities/create-maison-mere-aap-helper";
import { createMaisonMereAapLegalInformationDocumentsHelper } from "@/test/helpers/entities/create-maison-mere-aap-legal-information-documents-helper";

import { deleteOldMaisonMereAAPLegalInformationDocuments } from "./deleteOldMaisonMereAAPLegalInformationDocuments";

const createDocumentsWithFiles = async () => {
  const maisonMereAAP = await createMaisonMereAapHelper();
  const [attestationURSSAFFile, justificatifIdentiteDirigeantFile] =
    await Promise.all([createFileHelper(), createFileHelper()]);
  await createMaisonMereAapLegalInformationDocumentsHelper({
    maisonMereAAPId: maisonMereAAP.id,
    attestationURSSAFFileId: attestationURSSAFFile.id,
    justificatifIdentiteDirigeantFileId: justificatifIdentiteDirigeantFile.id,
  });
  return {
    maisonMereAAP,
    attestationURSSAFFile,
    justificatifIdentiteDirigeantFile,
  };
};

const getDocuments = (maisonMereAAPId: string) =>
  prismaClient.maisonMereAAPLegalInformationDocuments.findUnique({
    where: { maisonMereAAPId },
  });

const fileExists = async (fileId: string) =>
  (await prismaClient.file.count({ where: { id: fileId } })) === 1;

describe("deleteOldMaisonMereAAPLegalInformationDocuments", () => {
  test("deletes the files from S3, the file rows and the documents row", async () => {
    const deleteFileOrThrow = vi
      .spyOn(fileService, "deleteFileOrThrow")
      .mockResolvedValue(undefined);
    const {
      maisonMereAAP,
      attestationURSSAFFile,
      justificatifIdentiteDirigeantFile,
    } = await createDocumentsWithFiles();

    await deleteOldMaisonMereAAPLegalInformationDocuments({
      maisonMereAAPId: maisonMereAAP.id,
    });

    expect(deleteFileOrThrow).toHaveBeenCalledTimes(2);
    expect(await getDocuments(maisonMereAAP.id)).toBeNull();
    expect(await fileExists(attestationURSSAFFile.id)).toBe(false);
    expect(await fileExists(justificatifIdentiteDirigeantFile.id)).toBe(false);
  });

  test("removes from the DB only the files deleted from S3 when a deletion fails", async () => {
    const {
      maisonMereAAP,
      attestationURSSAFFile,
      justificatifIdentiteDirigeantFile,
    } = await createDocumentsWithFiles();
    vi.spyOn(fileService, "deleteFileOrThrow").mockImplementation(
      (path: string) =>
        path === justificatifIdentiteDirigeantFile.path
          ? Promise.reject(new Error("S3 error"))
          : Promise.resolve(),
    );

    await expect(
      deleteOldMaisonMereAAPLegalInformationDocuments({
        maisonMereAAPId: maisonMereAAP.id,
      }),
    ).rejects.toThrow("S3 error");

    expect(await getDocuments(maisonMereAAP.id)).toEqual(
      expect.objectContaining({
        attestationURSSAFFileId: null,
        justificatifIdentiteDirigeantFileId:
          justificatifIdentiteDirigeantFile.id,
      }),
    );
    expect(await fileExists(attestationURSSAFFile.id)).toBe(false);
    expect(await fileExists(justificatifIdentiteDirigeantFile.id)).toBe(true);
  });
});
