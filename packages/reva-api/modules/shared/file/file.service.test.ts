import { S3Client, S3ServiceException } from "@aws-sdk/client-s3";

import { deleteFileOrThrow } from "./file.service";

const s3Error = ({
  name,
  httpStatusCode,
}: {
  name: string;
  httpStatusCode: number;
}) =>
  new S3ServiceException({
    name,
    $fault: httpStatusCode < 500 ? "client" : "server",
    $metadata: { httpStatusCode },
  });

const mockS3Send = (implementation: () => Promise<unknown>) =>
  vi
    .spyOn(S3Client.prototype, "send")
    .mockImplementation(implementation as never);

describe("deleteFileOrThrow", () => {
  beforeEach(() => {
    vi.stubEnv("OUTSCALE_ACCESS_KEY_ID", "access-key");
    vi.stubEnv("OUTSCALE_SECRET_ACCESS_KEY", "secret-key");
    vi.stubEnv("OUTSCALE_BUCKET_NAME", "bucket");
    vi.stubEnv("OUTSCALE_BUCKET_REGION", "region");
    vi.stubEnv("OUTSCALE_OBJECT_STORAGE_ENDPOINT", "https://s3.example.com");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("deletes the file from S3", async () => {
    const send = mockS3Send(() => Promise.resolve({}));

    await deleteFileOrThrow("path/to/file.pdf");

    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].input).toEqual({
      Bucket: "bucket",
      Key: "path/to/file.pdf",
    });
  });

  test("throws when S3 fails", async () => {
    mockS3Send(() =>
      Promise.reject(s3Error({ name: "AccessDenied", httpStatusCode: 403 })),
    );

    await expect(deleteFileOrThrow("path/to/file.pdf")).rejects.toThrow(
      S3ServiceException,
    );
  });

  test("throws on a network error", async () => {
    mockS3Send(() => Promise.reject(new Error("ECONNRESET")));

    await expect(deleteFileOrThrow("path/to/file.pdf")).rejects.toThrow(
      "ECONNRESET",
    );
  });
});
