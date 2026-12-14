import { prismaClient } from "@/prisma/client";

export const getCategorieCohorteVaeCollectiveById = async ({
  categorieCohorteVaeCollectiveId,
}: {
  categorieCohorteVaeCollectiveId?: string;
}) =>
  categorieCohorteVaeCollectiveId
    ? prismaClient.categorieCohorteVaeCollective.findUnique({
        where: { id: categorieCohorteVaeCollectiveId },
      })
    : null;
