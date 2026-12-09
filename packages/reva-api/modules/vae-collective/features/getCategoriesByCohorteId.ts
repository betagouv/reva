import { prismaClient } from "@/prisma/client";

export const getCategoriesByCohorteId = async ({
  cohorteVaeCollectiveId,
}: {
  cohorteVaeCollectiveId: string;
}) =>
  prismaClient.cohorteVaeCollective
    .findUnique({
      where: { id: cohorteVaeCollectiveId },
    })
    .categorieCohorteVaeCollectives();
