import { File, Prisma } from "@prisma/client";

import { deleteFileOrThrow } from "@/modules/shared/file/file.service";

const isFile = (file: File | null): file is File => file !== null;

/**
 * Deletes the files (dossier de validation, optional files, aménagement spécifique justification)
 * of every dossier de validation of the candidacy, and clears the certifier correction request.
 * The dossier de validation file row cannot be deleted while its dossier exists,
 * and the dossier is kept for its dates and decision: the file is deleted from S3
 * and its row only keeps anonymized name and path.
 * Files are deleted from S3 first: an S3 error rolls back the transaction
 * and the anonymization can be retried, since deleting an object already absent from S3 succeeds.
 * Must run in the transaction that anonymizes the candidacy.
 */
export const anonymizeDossiersDeValidationOfCandidacy = async ({
  tx,
  candidacyId,
  anonymizationToken: token,
}: {
  tx: Prisma.TransactionClient;
  candidacyId: string;
  anonymizationToken: string;
}) => {
  const dossiersDeValidation = await tx.dossierDeValidation.findMany({
    where: { candidacyId },
    include: {
      dossierDeValidationFile: true,
      dossierDeValidationOtherFiles: { include: { file: true } },
      amenagementSpecifique: { include: { justificationFile: true } },
    },
  });

  if (dossiersDeValidation.length === 0) {
    return;
  }

  const dossierDeValidationFiles = dossiersDeValidation.map(
    (dossier) => dossier.dossierDeValidationFile,
  );
  const filesToDelete = dossiersDeValidation
    .flatMap((dossier) => [
      ...dossier.dossierDeValidationOtherFiles.map(({ file }) => file),
      dossier.amenagementSpecifique?.justificationFile ?? null,
    ])
    .filter(isFile);

  for (const file of [...dossierDeValidationFiles, ...filesToDelete]) {
    await deleteFileOrThrow(file.path);
  }

  const dossierDeValidationIds = dossiersDeValidation.map(
    (dossier) => dossier.id,
  );

  await tx.dossierDeValidationOtherFilesOnFile.deleteMany({
    where: { dossierDeValidationId: { in: dossierDeValidationIds } },
  });
  await tx.amenagementSpecifique.updateMany({
    where: { dossierDeValidationId: { in: dossierDeValidationIds } },
    data: {
      justificationFileId: null,
      justificationDescription: `justification-anonymisee-${token}`,
    },
  });
  await tx.file.deleteMany({
    where: { id: { in: filesToDelete.map((file) => file.id) } },
  });

  await tx.file.updateMany({
    where: { id: { in: dossierDeValidationFiles.map((file) => file.id) } },
    data: {
      name: `fichier-anonymise-${token}`,
      path: `fichier-supprime-${token}`,
    },
  });
  await tx.dossierDeValidation.updateMany({
    where: { id: { in: dossierDeValidationIds } },
    data: { decisionComment: null },
  });
};
