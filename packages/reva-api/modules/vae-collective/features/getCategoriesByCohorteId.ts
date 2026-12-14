import { prismaClient } from "@/prisma/client";

export const getCategoriesByCohorteId = async ({
  cohorteVaeCollectiveId,
}: {
  cohorteVaeCollectiveId: string;
}) =>
  prismaClient.categorieCohorteVaeCollective.findMany({
    where: { cohorteVaeCollectiveId },
    orderBy: { nom: "asc" },
  });
