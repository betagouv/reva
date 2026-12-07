import { SubscriptionRequestStatus } from "@prisma/client";
import { addDays, subDays, subYears } from "date-fns";

import * as fileService from "@/modules/shared/file/file.service";
import { prismaClient } from "@/prisma/client";
import { createFileHelper } from "@/test/helpers/entities/create-file-helper";

import { deleteExpiredPendingSubscriptionRequests } from "./deleteExpiredPendingSubscriptionRequests";

const TWO_YEARS_AGO = subYears(new Date(), 2);
const MORE_THAN_TWO_YEARS_AGO = subDays(TWO_YEARS_AGO, 1);
const LESS_THAN_TWO_YEARS_AGO = addDays(TWO_YEARS_AGO, 1);

const createSubscriptionRequest = async ({
  createdAt = MORE_THAN_TWO_YEARS_AGO,
  status = "PENDING",
}: {
  createdAt?: Date;
  status?: SubscriptionRequestStatus;
} = {}) => {
  const files = [
    await createFileHelper(),
    await createFileHelper(),
    await createFileHelper(),
    await createFileHelper(),
  ];

  // The file helper picks random words as paths: make them unique
  for (const file of files) {
    file.path = `subscription/${file.id}`;
    await prismaClient.file.update({
      where: { id: file.id },
      data: { path: file.path },
    });
  }

  const subscriptionRequest = await prismaClient.subscriptionRequest.create({
    data: {
      accountEmail: "jane.doe@example.com",
      accountFirstname: "Jane",
      accountLastname: "Doe",
      accountPhoneNumber: "0102030405",
      companyLegalStatus: "ASSOCIATION_LOI_1901",
      companyName: "Company",
      companySiret: "12345678901234",
      companyWebsite: "https://example.com",
      managerFirstname: "John",
      managerLastname: "Doe",
      delegataire: true,
      attestationURSSAFFileId: files[0].id,
      justificatifIdentiteDirigeantFileId: files[1].id,
      lettreDeDelegationFileId: files[2].id,
      justificatifIdentiteDelegataireFileId: files[3].id,
      createdAt,
      status,
    },
  });

  return { id: subscriptionRequest.id, files };
};

type CreatedRequest = Awaited<ReturnType<typeof createSubscriptionRequest>>;

const countRows = async ({ id, files }: CreatedRequest) => ({
  requests: await prismaClient.subscriptionRequest.count({ where: { id } }),
  files: await prismaClient.file.count({
    where: { id: { in: files.map((file) => file.id) } },
  }),
});

const DELETED = { requests: 0, files: 0 };
const KEPT = { requests: 1, files: 4 };

describe("deleteExpiredPendingSubscriptionRequests", () => {
  beforeEach(() => {
    vi.spyOn(fileService, "deleteFileOrThrow").mockResolvedValue(undefined);
  });

  test("deletes a request pending for more than 2 years and its files", async () => {
    const request = await createSubscriptionRequest();

    await deleteExpiredPendingSubscriptionRequests();

    expect(await countRows(request)).toEqual(DELETED);
    expect(fileService.deleteFileOrThrow).toHaveBeenCalledTimes(4);
    for (const file of request.files) {
      expect(fileService.deleteFileOrThrow).toHaveBeenCalledWith(file.path);
    }
  });

  test("keeps recent pending requests and rejected requests", async () => {
    const recent = await createSubscriptionRequest({
      createdAt: LESS_THAN_TWO_YEARS_AGO,
    });
    const rejected = await createSubscriptionRequest({ status: "REJECTED" });

    await deleteExpiredPendingSubscriptionRequests();

    expect(await countRows(recent)).toEqual(KEPT);
    expect(await countRows(rejected)).toEqual(KEPT);
    expect(fileService.deleteFileOrThrow).not.toHaveBeenCalled();
  });

  test("keeps a request whose file cannot be deleted from S3, still deletes the others, and retries on the next run", async () => {
    const failing = await createSubscriptionRequest();
    const other = await createSubscriptionRequest();
    const deleteFileOrThrow = vi
      .spyOn(fileService, "deleteFileOrThrow")
      .mockImplementation(async (path: string) => {
        if (path === failing.files[1].path) {
          throw new Error("S3 error");
        }
      });

    await deleteExpiredPendingSubscriptionRequests();

    expect(await countRows(failing)).toEqual(KEPT);
    expect(await countRows(other)).toEqual(DELETED);

    deleteFileOrThrow.mockResolvedValue(undefined);
    await deleteExpiredPendingSubscriptionRequests();

    expect(await countRows(failing)).toEqual(DELETED);
  });
});
