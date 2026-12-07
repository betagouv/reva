import { File, Prisma } from "@prisma/client";
import { subYears } from "date-fns";

import { deleteFileOrThrow } from "@/modules/shared/file/file.service";
import { logger } from "@/modules/shared/logger/logger";
import { prismaClient } from "@/prisma/client";

const PENDING_SUBSCRIPTION_REQUEST_RETENTION_IN_YEARS = 2;

const filesInclude = {
  attestationURSSAFFile: true,
  justificatifIdentiteDirigeantFile: true,
  lettreDeDelegationFile: true,
  justificatifIdentiteDelegataireFile: true,
} satisfies Prisma.SubscriptionRequestInclude;

type SubscriptionRequestWithFiles = Prisma.SubscriptionRequestGetPayload<{
  include: typeof filesInclude;
}>;

/**
 * Deletes the files from S3, then the request and the file rows from the DB.
 * The files cannot be removed from the DB one by one: check constraints forbid
 * a pending request without its mandatory files.
 */
const deleteSubscriptionRequest = async (
  subscriptionRequest: SubscriptionRequestWithFiles,
) => {
  const files = [
    subscriptionRequest.attestationURSSAFFile,
    subscriptionRequest.justificatifIdentiteDirigeantFile,
    subscriptionRequest.lettreDeDelegationFile,
    subscriptionRequest.justificatifIdentiteDelegataireFile,
  ].filter((file): file is File => !!file);

  for (const file of files) {
    await deleteFileOrThrow(file.path);
  }

  await prismaClient.$transaction([
    prismaClient.subscriptionRequest.delete({
      where: { id: subscriptionRequest.id },
    }),
    prismaClient.file.deleteMany({
      where: { id: { in: files.map((file) => file.id) } },
    }),
  ]);
};

/**
 * Deletes every AAP subscription request still pending 2 years after its creation, with its files.
 * A request that cannot be deleted is logged and retried on the next run; the others are still processed.
 */
export const deleteExpiredPendingSubscriptionRequests = async () => {
  const expiredSubscriptionRequests =
    await prismaClient.subscriptionRequest.findMany({
      where: {
        status: "PENDING",
        createdAt: {
          lt: subYears(
            new Date(),
            PENDING_SUBSCRIPTION_REQUEST_RETENTION_IN_YEARS,
          ),
        },
      },
      include: filesInclude,
    });

  let deletedCount = 0;

  for (const subscriptionRequest of expiredSubscriptionRequests) {
    try {
      await deleteSubscriptionRequest(subscriptionRequest);
      deletedCount++;
    } catch (error) {
      logger.error(
        {
          subscriptionRequestId: subscriptionRequest.id,
          error: error instanceof Error ? error.message : String(error),
        },
        "Impossible de supprimer la demande d'inscription AAP expirée",
      );
    }
  }

  logger.info(
    {
      expiredCount: expiredSubscriptionRequests.length,
      deletedCount,
      failedCount: expiredSubscriptionRequests.length - deletedCount,
    },
    "Suppression des demandes d'inscription AAP expirées terminée",
  );
};
