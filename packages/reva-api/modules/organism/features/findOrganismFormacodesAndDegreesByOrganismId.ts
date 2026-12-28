import { Degree, Formacode } from "@prisma/client";

import { processPaginationInfo } from "@/modules/shared/list/pagination";
import { prismaClient } from "@/prisma/client";

const DEFAULT_LIMIT = 10;

export const findOrganismFormacodesAndDegreesByOrganismId = async ({
  organismId,
  limit,
  offset,
}: {
  organismId: string;
  limit?: number;
  offset?: number;
}): Promise<PaginatedListResult<{ formacode: Formacode; degree: Degree }>> => {
  const realLimit = limit ?? DEFAULT_LIMIT;
  const realOffset = offset ?? 0;

  const whereClause = { organismId };

  const [formacodesAndDegrees, totalRows] = await Promise.all([
    prismaClient.organismOnFormacodeAndDegree.findMany({
      where: whereClause,
      select: { formacode: true, degree: true },
      orderBy: [
        { degree: { level: "asc" } },
        { formacode: { code: "asc" } },
        { id: "asc" },
      ],
      take: realLimit,
      skip: realOffset,
    }),
    prismaClient.organismOnFormacodeAndDegree.count({ where: whereClause }),
  ]);

  return {
    rows: formacodesAndDegrees,
    info: processPaginationInfo({
      totalRows,
      limit: realLimit,
      offset: realOffset,
    }),
  };
};
