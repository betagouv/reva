import { CANDIDAT_NON_TROUVE } from "@/modules/shared/errors/messages";
import { prismaClient } from "@/prisma/client";

export const getContactInformationCompletedByCandidateId = async ({
  candidateId,
}: {
  candidateId: string;
}): Promise<boolean> => {
  const candidate = await prismaClient.candidate.findUnique({
    where: { id: candidateId },
    include: { residenceCountry: true },
  });

  if (!candidate) {
    throw new Error(CANDIDAT_NON_TROUVE);
  }

  const livesInFrance = candidate.residenceCountry
    ? candidate.residenceCountry.label === "France"
    : true;

  return (
    (!livesInFrance || candidate.departmentId !== null) &&
    candidate.street !== null &&
    candidate.city !== null &&
    candidate.zip !== null &&
    candidate.phone !== null &&
    candidate.email !== null
  );
};
