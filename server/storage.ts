import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { id } from "./core";
const env = process.env;
export const mode = env.STORAGE || "local";
if (!["s3", "local"].includes(mode) || (mode === "s3" && !env.S3_BUCKET))
  throw Error("Invalid storage configuration");
const s3 =
  mode === "s3"
    ? new S3Client({
        endpoint: env.S3_ENDPOINT,
        forcePathStyle: !!env.S3_ENDPOINT,
        maxAttempts: 2,
      })
    : null;
const target = (key: string) => ({
  Bucket: env.S3_BUCKET,
  Key: "originals/" + id(key),
});
const folder = join(env.DOCSIFT_HOME || ".local", "originals");
const path = (key: string) => join(folder, id(key));
export async function store(key: string, data: Buffer) {
  if (s3)
    await s3.send(
      new PutObjectCommand({
        ...target(key),
        Body: data,
        ContentType: "application/octet-stream",
      }),
    );
  else {
    await mkdir(folder, { recursive: true, mode: 0o700 });
    await writeFile(path(key), data, { flag: "wx", mode: 0o600 });
  }
}
export async function read(key: string) {
  if (!s3) return readFile(path(key));
  const result = await s3.send(new GetObjectCommand(target(key)), {
    abortSignal: AbortSignal.timeout(15000),
  });
  return Buffer.from(await result.Body!.transformToByteArray());
}
export async function erase(key: string) {
  if (s3) await s3.send(new DeleteObjectCommand(target(key)));
  else await rm(path(key), { force: true });
}
