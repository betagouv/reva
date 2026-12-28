import { prismaClient } from "@/prisma/client";

export const findOrganismFormacodesAndDegreesByOrganismId = ({
  organismId,
}: {
  organismId: string;
}) =>
  prismaClient.organismOnFormacodeAndDegree.findMany({
    where: { organismId },
    select: { formacode: true, degree: true },
    orderBy: [{ degree: { level: "asc" } }, { formacode: { code: "asc" } }],
  });
