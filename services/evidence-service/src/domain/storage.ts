import { HttpException } from "@nestjs/common";
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createHash } from "node:crypto";
export const MB = 1024 * 1024;
export function fail(status: number, code: string, detail: string): never {
  throw new HttpException({ code, detail }, status);
}
export type Upload = { buffer: Buffer; originalname: string };
export async function inspect(file: Upload | undefined, project: boolean) {
  if (!file?.buffer.length)
    fail(422, "ARCHIVO_INVALIDO", "Adjunta un archivo válido.");
  const { fileTypeFromBuffer } = await import("file-type");
  const type = await fileTypeFromBuffer(file.buffer).catch(() => undefined);
  if (
    type?.mime !== "application/pdf" &&
    !(project && type?.mime === "application/zip")
  )
    fail(
      422,
      "ARCHIVO_INVALIDO",
      "El tipo real del archivo no está permitido.",
    );
  if (file.buffer.length > (project ? 25 : 10) * MB)
    fail(
      413,
      "ARCHIVO_DEMASIADO_GRANDE",
      "El archivo supera el límite permitido.",
    );
  return {
    nombreOriginal: file.originalname,
    tipoMime: type!.mime,
    tamanioBytes: file.buffer.length,
    sha256: createHash("sha256").update(file.buffer).digest("hex"),
  };
}
export abstract class StorageProvider {
  abstract put(key: string, body: Buffer, type: string): Promise<void>;
  abstract remove(key: string): Promise<void>;
  abstract sign(key: string): Promise<string>;
}
class S3Storage extends StorageProvider {
  protected readonly bucket = process.env.S3_BUCKET ?? "evidencias";
  constructor(
    protected readonly client = new S3Client({
      region: process.env.AWS_REGION ?? "us-east-1",
    }),
    private readonly signer = client,
  ) {
    super();
  }
  async put(Key: string, Body: Buffer, ContentType: string) {
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucket, Key, Body, ContentType }),
    );
  }
  async remove(Key: string) {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key }),
    );
  }
  sign(Key: string) {
    return getSignedUrl(
      this.signer,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key,
        ResponseContentDisposition: "attachment",
      }),
      { expiresIn: 300 },
    );
  }
}
class MinioStorage extends S3Storage {
  constructor() {
    const options = {
      region: process.env.AWS_REGION ?? "us-east-1",
      forcePathStyle: true,
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY ?? "",
        secretAccessKey: process.env.S3_SECRET_KEY ?? "",
      },
    };
    const endpoint = process.env.S3_ENDPOINT ?? "http://minio:9000";
    super(
      new S3Client({ ...options, endpoint }),
      new S3Client({
        ...options,
        endpoint: process.env.S3_PUBLIC_ENDPOINT ?? endpoint,
      }),
    );
  }
}
export function storage() {
  return process.env.STORAGE_PROVIDER === "s3"
    ? new S3Storage()
    : new MinioStorage();
}
