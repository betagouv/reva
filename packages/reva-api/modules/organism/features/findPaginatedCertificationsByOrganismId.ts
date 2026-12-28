import { Prisma } from "@prisma/client";

import { Certification } from "@/modules/referential/referential.types";
import { processPaginationInfo } from "@/modules/shared/list/pagination";
import { prismaClient } from "@/prisma/client";

const DEFAULT_LIMIT = 10;

// Fixed degree referential (see prisma/seed/referentials/table-degrees.ts).
const DEGREE_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8];

// Prisma cannot compare certification.level to degree.level across a relation,
// so each level gets its own branch where the comparison is a constant.
const matchesOrganismFormacodeAndDegree = (
  organismId: string,
  level: number,
): Prisma.CertificationWhereInput => ({
  level,
  certificationOnFormacode: {
    some: {
      formacode: {
        organismOnFormacodeAndDegrees: {
          some: { organismId, degree: { level } },
        },
      },
    },
  },
});

export const findPaginatedCertificationsByOrganismId = async ({
  organismId,
  limit,
  offset,
}: {
  organismId: string;
  limit?: number;
  offset?: number;
}): Promise<PaginatedListResult<Certification>> => {
  const realLimit = limit ?? DEFAULT_LIMIT;
  const realOffset = offset ?? 0;

  const whereClause: Prisma.CertificationWhereInput = {
    visible: true,
    certificationOnConventionCollective: { none: {} },
    OR: DEGREE_LEVELS.map((level) =>
      matchesOrganismFormacodeAndDegree(organismId, level),
    ),
  };

  const [certifications, totalRows] = await Promise.all([
    prismaClient.certification.findMany({
      where: whereClause,
      orderBy: [{ label: "asc" }, { id: "asc" }],
      take: realLimit,
      skip: realOffset,
    }),
    prismaClient.certification.count({ where: whereClause }),
  ]);

  return {
    rows: certifications.map((c) => ({ ...c, codeRncp: c.rncpId })),
    info: processPaginationInfo({
      totalRows,
      limit: realLimit,
      offset: realOffset,
    }),
  };
};
