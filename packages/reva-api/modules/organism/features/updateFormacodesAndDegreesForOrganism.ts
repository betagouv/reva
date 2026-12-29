import {
  AAPAuditLogUserInfo,
  logAAPAuditEvent,
} from "@/modules/aap-log/features/logAAPAuditEvent";
import { prismaClient } from "@/prisma/client";

type FormacodeAndDegree = { formacodeId: string; degreeId: string };

const assertFormacodesAreV14SubDomains = async (formacodeIds: string[]) => {
  const uniqueFormacodeIds = [...new Set(formacodeIds)];
  const validFormacodesCount = await prismaClient.formacode.count({
    where: {
      id: { in: uniqueFormacodeIds },
      version: "v14",
      type: "SUB_DOMAIN",
    },
  });

  if (validFormacodesCount !== uniqueFormacodeIds.length) {
    throw new Error(
      "Les formacodes sélectionnés doivent correspondre à des sous domaines",
    );
  }
};

export const updateFormacodesAndDegreesForOrganism = async ({
  organismId,
  formacodesAndDegrees,
  userInfo,
}: {
  organismId: string;
  formacodesAndDegrees: FormacodeAndDegree[];
  userInfo: AAPAuditLogUserInfo;
}) => {
  await assertFormacodesAreV14SubDomains(
    formacodesAndDegrees.map(({ formacodeId }) => formacodeId),
  );

  const [, , organism] = await prismaClient.$transaction([
    prismaClient.organismOnFormacodeAndDegree.deleteMany({
      where: { organismId },
    }),
    prismaClient.organismOnFormacodeAndDegree.createMany({
      data: formacodesAndDegrees.map(({ formacodeId, degreeId }) => ({
        organismId,
        formacodeId,
        degreeId,
      })),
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
