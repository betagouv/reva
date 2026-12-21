import { prismaClient } from "@/prisma/client";

export const getCandidacyCountByCategorieCohorteVaeCollectiveId = async ({
  categorieCohorteVaeCollectiveId,
}: {
  categorieCohorteVaeCollectiveId: string;
}) =>
  prismaClient.candidacy.count({
    where: {
      categorieCohorteVaeCollectiveId,
    },
  });
