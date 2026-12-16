import { Prisma } from "@prisma/client";

import { processPaginationInfo } from "@/modules/shared/list/pagination";
import { prismaClient } from "@/prisma/client";

type CategorieFilter = {
  categorieCohorteVaeCollectiveIds?: string[];
  includeCandidaciesWithoutCategorie?: boolean;
};

export const getCandidaciesByCohorteId = async ({
  limit,
  offset,
  cohorteVaeCollectiveId,
  categorieCohorteVaeCollectiveIds,
  includeCandidaciesWithoutCategorie,
}: {
  limit?: number;
  offset?: number;
  cohorteVaeCollectiveId: string;
} & CategorieFilter) => {
  const realOffset = offset || 0;
  const realLimit = limit || 10000;

  const where: Prisma.CandidacyWhereInput = {
    cohorteVaeCollectiveId,
    ...buildCategorieFilter({
      categorieCohorteVaeCollectiveIds,
      includeCandidaciesWithoutCategorie,
    }),
  };

  const [total, candidacies] = await Promise.all([
    prismaClient.candidacy.count({ where }),
    prismaClient.candidacy.findMany({
      orderBy: { createdAt: "desc" },
      where,
      skip: realOffset,
      take: realLimit,
    }),
  ]);

  return {
    rows: candidacies,
    info: processPaginationInfo({
      totalRows: total,
      limit: realLimit,
      offset: realOffset,
    }),
  };
};

const buildCategorieFilter = ({
  categorieCohorteVaeCollectiveIds,
  includeCandidaciesWithoutCategorie,
}: CategorieFilter): Prisma.CandidacyWhereInput => {
  const conditions: Prisma.CandidacyWhereInput[] = [];

  if (categorieCohorteVaeCollectiveIds?.length) {
    conditions.push({
      categorieCohorteVaeCollectiveId: { in: categorieCohorteVaeCollectiveIds },
    });
  }

  if (includeCandidaciesWithoutCategorie) {
    conditions.push({ categorieCohorteVaeCollectiveId: null });
  }

  return conditions.length ? { OR: conditions } : {};
};
