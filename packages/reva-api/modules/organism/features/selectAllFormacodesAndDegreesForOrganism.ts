import {
  AAPAuditLogUserInfo,
  logAAPAuditEvent,
} from "@/modules/aap-log/features/logAAPAuditEvent";
import { prismaClient } from "@/prisma/client";

const EXCLUDED_DEGREE_LEVELS = [1, 2];

export const selectAllFormacodesAndDegreesForOrganism = async ({
  organismId,
  userInfo,
}: {
  organismId: string;
  userInfo: AAPAuditLogUserInfo;
}) => {
  const [formacodes, degrees] = await Promise.all([
    prismaClient.formacode.findMany({
      where: { version: "v14", type: "SUB_DOMAIN" },
      select: { id: true },
    }),
    prismaClient.degree.findMany({
      where: { level: { notIn: EXCLUDED_DEGREE_LEVELS } },
      select: { id: true },
    }),
  ]);

  const formacodesAndDegrees = formacodes.flatMap(({ id: formacodeId }) =>
    degrees.map(({ id: degreeId }) => ({ organismId, formacodeId, degreeId })),
  );

  const [, , organism] = await prismaClient.$transaction([
    prismaClient.organismOnFormacodeAndDegree.deleteMany({
      where: { organismId },
    }),
    prismaClient.organismOnFormacodeAndDegree.createMany({
      data: formacodesAndDegrees,
    }),
    prismaClient.organism.findUniqueOrThrow({ where: { id: organismId } }),
  ]);

  if (organism.maisonMereAAPId) {
    await logAAPAuditEvent({
      eventType: "ORGANISM_DEGREES_AND_FORMACODES_UPDATED",
      maisonMereAAPId: organism.maisonMereAAPId,
      userInfo,
      details: {
        organismId: organism.id,
        organismLabel: organism.label,
        modaliteAccompagnement: organism.modaliteAccompagnement,
      },
    });
  }

  return organism;
};
