import { Prisma } from "@prisma/client";

import { deleteFileOrThrow } from "@/modules/shared/file/file.service";

/**
 * Deletes the convocation files of every jury of the candidacy
 * and clears their free-text fields (time, place and information of the session, result comment).
 * Results, dates and results by competence bloc are kept.
 * Files are deleted from S3 first: an S3 error rolls back the transaction
 * and the anonymization can be retried, since deleting an object already absent from S3 succeeds.
 * Must run in the transaction that anonymizes the candidacy.
 */
export const anonymizeJurysOfCandidacy = async ({
  tx,
  candidacyId,
}: {
  tx: Prisma.TransactionClient;
  candidacyId: string;
}) => {
  const jurys = await tx.jury.findMany({
    where: { candidacyId },
    include: { convocationFile: true },
  });

  if (jurys.length === 0) {
    return;
  }

  const convocationFiles = jurys.flatMap((jury) => jury.convocationFile ?? []);

  for (const file of convocationFiles) {
    await deleteFileOrThrow(file.path);
  }

  await tx.jury.updateMany({
    where: { id: { in: jurys.map((jury) => jury.id) } },
    data: {
      convocationFileId: null,
      timeOfSession: null,
      addressOfSession: null,
      informationOfSession: null,
      informationOfResult: null,
    },
  });
  await tx.file.deleteMany({
    where: { id: { in: convocationFiles.map((file) => file.id) } },
  });
};
