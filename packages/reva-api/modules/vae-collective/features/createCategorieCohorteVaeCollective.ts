import { prismaClient } from "@/prisma/client";

export const createCategorieCohorteVaeCollective = async ({
  cohorteVaeCollectiveId,
  nomCategorie,
}: {
  cohorteVaeCollectiveId: string;
  nomCategorie: string;
}) =>
  prismaClient.categorieCohorteVaeCollective.create({
    data: { nom: nomCategorie, cohorteVaeCollectiveId },
  });
