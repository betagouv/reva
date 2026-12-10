import { prismaClient } from "@/prisma/client";

export const deleteCategorieCohorteVaeCollective = async ({
  cohorteVaeCollectiveId,
  categorieCohorteVaeCollectiveId,
}: {
  cohorteVaeCollectiveId: string;
  categorieCohorteVaeCollectiveId: string;
}) =>
  prismaClient.categorieCohorteVaeCollective.delete({
    where: { id: categorieCohorteVaeCollectiveId, cohorteVaeCollectiveId },
  });
