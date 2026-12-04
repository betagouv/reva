import { File, Prisma } from "@prisma/client";

import { deleteFileOrThrow } from "@/modules/shared/file/file.service";
import { prismaClient } from "@/prisma/client";

type LegalInformationFileIdField =
  | "attestationURSSAFFileId"
  | "justificatifIdentiteDirigeantFileId"
  | "lettreDeDelegationFileId"
  | "justificatifIdentiteDelegataireFileId";

/**
 * Deletes a legal information file from S3, then unlinks it from the documents
 * and deletes its row, so the DB never references a file already deleted from S3.
 */
const deleteLegalInformationFile = async ({
  tx,
  maisonMereAAPId,
  file,
  fileIdField,
}: {
  tx: Prisma.TransactionClient;
  maisonMereAAPId: string;
  file: File;
  fileIdField: LegalInformationFileIdField;
}) => {
  await deleteFileOrThrow(file.path);

  await tx.maisonMereAAPLegalInformationDocuments.update({
    where: { maisonMereAAPId },
    data: { [fileIdField]: null },
  });

  await tx.file.delete({ where: { id: file.id } });
};

/**
 * Deletes the legal information documents of a maison mère AAP: each file from S3 then from the DB,
 * then the documents row.
 * An S3 deletion error is thrown: the files deleted so far are also gone from the DB,
 * the others and the documents row are kept, and the caller can retry.
 * Inside a transaction, the error rolls back the DB deletions too: the retry then deletes
 * the files already absent from S3 again, which succeeds.
 */
export const deleteOldMaisonMereAAPLegalInformationDocuments = async ({
  maisonMereAAPId,
  tx = prismaClient,
}: {
  maisonMereAAPId: string;
  tx?: Prisma.TransactionClient;
}) => {
  const oldDocuments =
    await tx.maisonMereAAPLegalInformationDocuments.findUnique({
      where: { maisonMereAAPId },
      include: {
        attestationURSSAFFile: true,
        justificatifIdentiteDirigeantFile: true,
        lettreDeDelegationFile: true,
        justificatifIdentiteDelegataireFile: true,
      },
    });

  const filesWithIdField: [
    File | null | undefined,
    LegalInformationFileIdField,
  ][] = [
    [oldDocuments?.attestationURSSAFFile, "attestationURSSAFFileId"],
    [
      oldDocuments?.justificatifIdentiteDirigeantFile,
      "justificatifIdentiteDirigeantFileId",
    ],
    [oldDocuments?.lettreDeDelegationFile, "lettreDeDelegationFileId"],
    [
      oldDocuments?.justificatifIdentiteDelegataireFile,
      "justificatifIdentiteDelegataireFileId",
    ],
  ];

  for (const [file, fileIdField] of filesWithIdField) {
    if (file) {
      await deleteLegalInformationFile({
        tx,
        maisonMereAAPId,
        file,
        fileIdField,
      });
    }
  }

  await tx.maisonMereAAPLegalInformationDocuments.delete({
    where: { maisonMereAAPId },
  });
};
