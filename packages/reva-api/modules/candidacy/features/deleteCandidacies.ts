import { prismaClient } from "@/prisma/client";

import { deleteCandidacyNonCascadingRelations } from "../utils/deleteCandidacyNonCascadingRelations";

/**
 * Hard deletes the given candidacies and all their related data, in a single transaction.
 * Files (DB rows and S3 objects) are not deleted.
 */
export const deleteCandidacies = async ({
  candidacyIds,
}: {
  candidacyIds: string[];
}) => {
  if (candidacyIds.length === 0) {
    return;
  }

  const candidacyWhere = { id: { in: candidacyIds } };

  await prismaClient.$transaction([
    ...deleteCandidacyNonCascadingRelations(candidacyWhere),
    prismaClient.candidacy.deleteMany({ where: candidacyWhere }),
  ]);
};
