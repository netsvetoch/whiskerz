import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3"
import type { SyncConfig } from "./types"

function createS3Client(config: SyncConfig): S3Client {
  return new S3Client({
    endpoint: config.s3Endpoint,
    region: config.s3Region,
    credentials: {
      accessKeyId: config.s3AccessKey,
      secretAccessKey: config.s3SecretKey,
    },
    forcePathStyle: true,
  })
}

export async function uploadAudio(
  config: SyncConfig,
  recordingId: string,
  blob: Blob,
): Promise<string> {
  const client = createS3Client(config)
  const ext = blob.type.includes("mp4") ? "mp4" : "webm"
  const key = `${recordingId}.${ext}`

  await client.send(
    new PutObjectCommand({
      Bucket: config.s3Bucket,
      Key: key,
      Body: new Uint8Array(await blob.arrayBuffer()),
      ContentType: blob.type,
    }),
  )

  return key
}

export async function downloadAudio(
  config: SyncConfig,
  key: string,
): Promise<Blob> {
  const client = createS3Client(config)
  const response = await client.send(
    new GetObjectCommand({
      Bucket: config.s3Bucket,
      Key: key,
    }),
  )

  const stream = response.Body
  if (!stream) throw new Error("Empty response from S3")

  const bytes = await stream.transformToByteArray()
  const contentType = response.ContentType || "audio/webm"
  return new Blob([bytes.buffer as ArrayBuffer], { type: contentType })
}

export async function deleteAudio(
  config: SyncConfig,
  key: string,
): Promise<void> {
  const client = createS3Client(config)
  await client.send(
    new DeleteObjectCommand({
      Bucket: config.s3Bucket,
      Key: key,
    }),
  )
}

export async function headAudio(
  config: SyncConfig,
  key: string,
): Promise<boolean> {
  const client = createS3Client(config)
  try {
    await client.send(
      new HeadObjectCommand({
        Bucket: config.s3Bucket,
        Key: key,
      }),
    )
    return true
  } catch {
    return false
  }
}
