import { Prisma } from "@prisma/client";

import { prismaClient } from "@/prisma/client";

/**
 * Deletes the candidacy relations that have no `onDelete: Cascade`.
 * Returns lazy Prisma operations, to be run in a `$transaction`
 * before deleting the candidacies themselves,
 * or their candidate.
 */
export const deleteCandidacyNonCascadingRelations = (
  candidacyWhere: Prisma.CandidacyWhereInput,
) => [
  prismaClient.fundingRequestBatch.deleteMany({
    where: { fundingRequest: { candidacy: candidacyWhere } },
  }),
  prismaClient.fundingRequestBatchUnifvae.deleteMany({
    where: { fundingRequest: { candidacy: candidacyWhere } },
  }),
  prismaClient.fundingRequest.deleteMany({
    where: { candidacy: candidacyWhere },
  }),
  prismaClient.fundingRequestUnifvae.deleteMany({
    where: { candidacy: candidacyWhere },
  }),
  prismaClient.paymentRequestBatch.deleteMany({
    where: { paymentRequest: { candidacy: candidacyWhere } },
  }),
  prismaClient.paymentRequestBatchUnifvae.deleteMany({
    where: { paymentRequestUnifvae: { candidacy: candidacyWhere } },
  }),
  prismaClient.paymentRequest.deleteMany({
    where: { candidacy: candidacyWhere },
  }),
  prismaClient.paymentRequestUnifvae.deleteMany({
    where: { candidacy: candidacyWhere },
  }),
  prismaClient.candidacyCandidateInfo.deleteMany({
    where: { candidacy: candidacyWhere },
  }),
];
