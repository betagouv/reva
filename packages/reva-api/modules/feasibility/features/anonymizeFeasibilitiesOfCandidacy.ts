import { File, Prisma } from "@prisma/client";
import { uniqBy } from "lodash";

import { deleteFileOrThrow } from "@/modules/shared/file/file.service";

const isFile = (file: File | null): file is File => file !== null;

/**
 * Deletes the files (identity documents, sworn statement, attachments, PDF feasibility files,
 * generated DFF and certifier decision files) of every feasibility of the candidacy,
 * and clears the AAP, prerequisites, competence blocs and certifier free-text comments.
 * Decisions, states and the other structured data are kept.
 * The candidate's comment on the AAP opinion and the complement of experience
 * related to the targeted parcours are kept too.
 * Files are deleted from S3 first: an S3 error rolls back the transaction
 * and the anonymization can be retried, since deleting an object already absent from S3 succeeds.
 * Must run in the transaction that anonymizes the candidacy.
 */
export const anonymizeFeasibilitiesOfCandidacy = async ({
  tx,
  candidacyId,
}: {
  tx: Prisma.TransactionClient;
  candidacyId: string;
}) => {
  const feasibilities = await tx.feasibility.findMany({
    where: { candidacyId },
    include: {
      decisionFile: true,
      feasibilityDecisionHistory: { include: { decisionFile: true } },
      feasibilityUploadedPdf: {
        include: {
          feasibilityFile: true,
          IDFile: true,
          documentaryProofFile: true,
          certificateOfAttendanceFile: true,
        },
      },
      dematerializedFeasibilityFile: {
        include: {
          swornStatementFile: true,
          feasibilityFile: true,
          attachments: { include: { file: true } },
        },
      },
    },
  });

  if (feasibilities.length === 0) {
    return;
  }

  const files = uniqBy(
    feasibilities
      .flatMap((feasibility) => {
        const uploadedPdf = feasibility.feasibilityUploadedPdf;
        const dff = feasibility.dematerializedFeasibilityFile;
        return [
          feasibility.decisionFile,
          ...feasibility.feasibilityDecisionHistory.map((d) => d.decisionFile),
          uploadedPdf?.feasibilityFile ?? null,
          uploadedPdf?.IDFile ?? null,
          uploadedPdf?.documentaryProofFile ?? null,
          uploadedPdf?.certificateOfAttendanceFile ?? null,
          dff?.swornStatementFile ?? null,
          dff?.feasibilityFile ?? null,
          ...(dff?.attachments.map((attachment) => attachment.file) ?? []),
        ];
      })
      .filter(isFile),
    (file) => file.id,
  );

  for (const file of files) {
    await deleteFileOrThrow(file.path);
  }

  const feasibilityIds = feasibilities.map((feasibility) => feasibility.id);
  const dffIds = feasibilities.flatMap(
    (feasibility) => feasibility.dematerializedFeasibilityFile?.id ?? [],
  );

  // Rows referencing the files without ON DELETE SET NULL are deleted or unlinked first
  await tx.feasibilityUploadedPdf.deleteMany({
    where: { feasibilityId: { in: feasibilityIds } },
  });
  await tx.dFFAttachment.deleteMany({
    where: { dematerializedFeasibilityFileId: { in: dffIds } },
  });

  await tx.dematerializedFeasibilityFile.updateMany({
    where: { id: { in: dffIds } },
    data: {
      swornStatementFileId: null,
      feasibilityFileId: null,
      aapDecisionComment: null,
      prerequisitesComment: null,
    },
  });
  await tx.dFFCertificationCompetenceBloc.updateMany({
    where: { dematerializedFeasibilityFileId: { in: dffIds } },
    data: { text: null },
  });

  await tx.feasibility.updateMany({
    where: { id: { in: feasibilityIds } },
    data: { decisionFileId: null, decisionComment: null },
  });
  await tx.feasibilityDecision.updateMany({
    where: { feasibilityId: { in: feasibilityIds } },
    data: { decisionFileId: null, decisionComment: null },
  });

  await tx.file.deleteMany({
    where: { id: { in: files.map((file) => file.id) } },
  });
};
