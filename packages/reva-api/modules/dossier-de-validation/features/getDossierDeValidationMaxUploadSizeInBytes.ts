import { prismaClient } from "@/prisma/client";

export const reducedMaxUploadFileSizeInBytes = 10_485_760;
export const maxUploadFileSizeInBytes = 31_457_280;

export const getDossierDeValidationMaxUploadSizeInBytes = async ({
  candidacyId,
}: {
  candidacyId: string;
}) => {
  const candidacy = await prismaClient.candidacy.findUnique({
    where: { id: candidacyId },
    select: {
      certification: {
        select: {
          certificationAuthorityStructure: {
            select: { hasReducedDvSize: true },
          },
        },
      },
    },
  });

  const hasReducedDvSize =
    candidacy?.certification?.certificationAuthorityStructure
      ?.hasReducedDvSize ?? false;

  return hasReducedDvSize
    ? reducedMaxUploadFileSizeInBytes
    : maxUploadFileSizeInBytes;
};
