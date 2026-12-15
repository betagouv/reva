import { S3Client, S3ServiceException } from "@aws-sdk/client-s3";

import { buildContentDisposition, deleteFileOrThrow } from "./file.service";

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

describe("buildContentDisposition", () => {
  test("should return undefined when no filename is given", () => {
    expect(buildContentDisposition()).toBeUndefined();
  });

  test("should keep a plain ASCII filename as is", () => {
    expect(buildContentDisposition("trame.odt")).toBe(
      "inline; filename=\"trame.odt\"; filename*=UTF-8''trame.odt",
    );
  });

  test("should percent-encode apostrophes and use an ASCII fallback for accents", () => {
    expect(
      buildContentDisposition("Livret de validation de l'expérience DEASS.odt"),
    ).toBe(
      "inline; filename=\"Livret de validation de l'experience DEASS.odt\"; filename*=UTF-8''Livret%20de%20validation%20de%20l%27exp%C3%A9rience%20DEASS.odt",
    );
  });

  test("should percent-encode parentheses and asterisks in filename*", () => {
    expect(buildContentDisposition("dossier (v2)*.pdf")).toContain(
      "filename*=UTF-8''dossier%20%28v2%29%2A.pdf",
    );
  });

  test("should remove quotes, backslashes and line breaks", () => {
    expect(buildContentDisposition('a"b\\c\r\nd.pdf')).toBe(
      "inline; filename=\"abcd.pdf\"; filename*=UTF-8''abcd.pdf",
    );
  });

  test("should replace non-latin characters in the ASCII fallback", () => {
    expect(buildContentDisposition("文件.pdf")).toBe(
      "inline; filename=\"__.pdf\"; filename*=UTF-8''%E6%96%87%E4%BB%B6.pdf",
    );
  });
});
