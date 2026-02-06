import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutBucketCorsCommand, CreateMultipartUploadCommand, UploadPartCommand, CompleteMultipartUploadCommand, AbortMultipartUploadCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID, createHash } from "crypto";

const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID || "";
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID || "";
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY || "";
const R2_BUCKET = process.env.R2_BUCKET || "reputlytv";
const R2_PUBLIC_BASE_URL = process.env.R2_PUBLIC_BASE_URL || "";

let r2Client: S3Client | null = null;

function getR2Client(): S3Client {
  if (!r2Client) {
    if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
      throw new Error(
        "R2 credentials not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY environment variables."
      );
    }
    
    const accountId = R2_ACCOUNT_ID.trim();
    const endpoint = `https://${accountId}.r2.cloudflarestorage.com`;
    console.log(`[R2] Initializing client with endpoint: ${endpoint}`);
    console.log(`[R2] Bucket: ${R2_BUCKET}`);
    console.log(`[R2] Node version: ${process.version}`);
    
    // Use default HTTPS handling - AWS SDK v3 handles TLS correctly
    r2Client = new S3Client({
      region: "auto",
      endpoint,
      credentials: {
        accessKeyId: R2_ACCESS_KEY_ID.trim(),
        secretAccessKey: R2_SECRET_ACCESS_KEY.trim(),
      },
      forcePathStyle: true,
    });
  }
  return r2Client;
}

export function isR2Configured(): boolean {
  return !!(R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_PUBLIC_BASE_URL);
}

export function getR2PublicBaseUrl(): string {
  if (!R2_PUBLIC_BASE_URL) {
    throw new Error("R2_PUBLIC_BASE_URL not configured");
  }
  return R2_PUBLIC_BASE_URL;
}

function generateMediaKey(originalFilename: string, organizationId?: number | null): string {
  const timestamp = Date.now();
  const uuid = randomUUID();
  const sanitizedFilename = originalFilename.replace(/[^a-zA-Z0-9.-]/g, "_");
  const orgPrefix = organizationId ? `org-${organizationId}` : "shared";
  return `media/${orgPrefix}/${timestamp}-${uuid}-${sanitizedFilename}`;
}

export interface UploadResult {
  key: string;
  url: string;
  mimeType: string;
  size: number;
}

export async function uploadMediaToR2(
  fileBuffer: Buffer,
  originalFilename: string,
  mimeType: string,
  organizationId?: number | null
): Promise<UploadResult> {
  const client = getR2Client();
  const key = generateMediaKey(originalFilename, organizationId);
  
  const command = new PutObjectCommand({
    Bucket: R2_BUCKET,
    Key: key,
    Body: fileBuffer,
    ContentType: mimeType,
  });
  
  try {
    console.log(`[R2] Uploading ${key} (${fileBuffer.length} bytes, ${mimeType})`);
    await client.send(command);
    console.log(`[R2] Upload successful: ${key}`);
  } catch (err: any) {
    console.error('[R2] Upload failed', {
      code: err.code,
      message: err.message,
      name: err.name,
      key,
      bucket: R2_BUCKET,
      endpoint: `https://${R2_ACCOUNT_ID.trim()}.r2.cloudflarestorage.com`,
    });
    throw err;
  }
  
  const publicUrl = `${getR2PublicBaseUrl()}/${key}`;
  
  return {
    key,
    url: publicUrl,
    mimeType,
    size: fileBuffer.length,
  };
}

export async function deleteMediaFromR2(key: string): Promise<void> {
  const client = getR2Client();
  
  const command = new DeleteObjectCommand({
    Bucket: R2_BUCKET,
    Key: key,
  });
  
  await client.send(command);
}

export function getPublicUrl(key: string): string {
  return `${getR2PublicBaseUrl()}/${key}`;
}

export function extractKeyFromUrl(url: string): string | null {
  const baseUrl = getR2PublicBaseUrl();
  if (url.startsWith(baseUrl)) {
    return url.slice(baseUrl.length + 1);
  }
  return null;
}

const checksumCache = new Map<string, { checksum: string; timestamp: number }>();
const CHECKSUM_CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

export async function getMediaChecksum(key: string): Promise<string | null> {
  const cached = checksumCache.get(key);
  if (cached && Date.now() - cached.timestamp < CHECKSUM_CACHE_TTL) {
    return cached.checksum;
  }

  try {
    const client = getR2Client();
    
    const command = new GetObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
    });
    
    const response = await client.send(command);
    
    if (!response.Body) {
      console.error(`[R2] No body returned for key: ${key}`);
      return null;
    }
    
    const chunks: Uint8Array[] = [];
    const stream = response.Body as AsyncIterable<Uint8Array>;
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks);
    
    const hash = createHash("md5");
    hash.update(buffer);
    const checksum = hash.digest("hex");
    
    checksumCache.set(key, { checksum, timestamp: Date.now() });
    
    return checksum;
  } catch (error) {
    console.error(`[R2] Error computing checksum for ${key}:`, error);
    return null;
  }
}

export function clearChecksumCache(): void {
  checksumCache.clear();
}

export async function configureR2Cors(): Promise<void> {
  const client = getR2Client();
  const command = new PutBucketCorsCommand({
    Bucket: R2_BUCKET,
    CORSConfiguration: {
      CORSRules: [
        {
          AllowedOrigins: ["*"],
          AllowedMethods: ["GET", "PUT", "HEAD"],
          AllowedHeaders: ["*"],
          ExposeHeaders: ["ETag"],
          MaxAgeSeconds: 3600,
        },
      ],
    },
  });
  await client.send(command);
  console.log("[R2] CORS configuration applied successfully");
}

// Generate a presigned URL for direct client upload to R2
export async function getPresignedUploadUrl(
  organizationId?: number | null,
  expiresIn: number = 900,
  contentType?: string,
  filename?: string
): Promise<{ uploadUrl: string; objectKey: string; publicUrl: string }> {
  const client = getR2Client();
  const objectKey = generateMediaKey(filename || "upload", organizationId);
  
  const command = new PutObjectCommand({
    Bucket: R2_BUCKET,
    Key: objectKey,
    ...(contentType ? { ContentType: contentType } : {}),
  });
  
  const uploadUrl = await getSignedUrl(client, command, { expiresIn });
  const publicUrl = `${getR2PublicBaseUrl()}/${objectKey}`;
  
  return { uploadUrl, objectKey, publicUrl };
}

// Check if an object exists in R2
export async function objectExists(key: string): Promise<boolean> {
  try {
    const client = getR2Client();
    const command = new HeadObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
    });
    await client.send(command);
    return true;
  } catch (error: any) {
    if (error.name === "NotFound" || error.$metadata?.httpStatusCode === 404) {
      return false;
    }
    throw error;
  }
}

export interface ApkUploadResult {
  key: string;
  url: string;
  checksumSha256: string;
  sizeBytes: number;
}

export async function uploadApkToR2(
  fileBuffer: Buffer,
  versionCode: number
): Promise<ApkUploadResult> {
  const client = getR2Client();
  const key = `apk/exibit-tv-${versionCode}.apk`;
  
  const hash = createHash("sha256");
  hash.update(fileBuffer);
  const checksumSha256 = hash.digest("hex");
  
  const command = new PutObjectCommand({
    Bucket: R2_BUCKET,
    Key: key,
    Body: fileBuffer,
    ContentType: "application/vnd.android.package-archive",
  });
  
  try {
    console.log(`[R2] Uploading APK ${key} (${fileBuffer.length} bytes)`);
    await client.send(command);
    console.log(`[R2] APK upload successful: ${key}`);
  } catch (err: any) {
    console.error('[R2] APK upload failed', {
      code: err.code,
      message: err.message,
      name: err.name,
      key,
      bucket: R2_BUCKET,
    });
    throw err;
  }
  
  // Use domain-based proxy URL instead of direct R2 URL
  // This allows the APK to be downloaded from exibit.tv/api/tv/apk/:versionCode
  const proxyUrl = `/api/tv/apk/${versionCode}`;
  
  return {
    key,
    url: proxyUrl,
    checksumSha256,
    sizeBytes: fileBuffer.length,
  };
}

export async function deleteApkFromR2(versionCode: number): Promise<void> {
  const client = getR2Client();
  const key = `apk/exibit-tv-${versionCode}.apk`;
  
  const command = new DeleteObjectCommand({
    Bucket: R2_BUCKET,
    Key: key,
  });
  
  await client.send(command);
  console.log(`[R2] Deleted APK: ${key}`);
}

// Download a file from R2 as a Buffer
export async function downloadFromR2(key: string): Promise<Buffer | null> {
  try {
    const client = getR2Client();
    
    const command = new GetObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
    });
    
    console.log(`[R2] Downloading: ${key}`);
    const response = await client.send(command);
    
    if (!response.Body) {
      console.error(`[R2] No body returned for key: ${key}`);
      return null;
    }
    
    const chunks: Uint8Array[] = [];
    const stream = response.Body as AsyncIterable<Uint8Array>;
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks);
    console.log(`[R2] Downloaded ${buffer.length} bytes from: ${key}`);
    
    return buffer;
  } catch (error: any) {
    if (error.name === "NoSuchKey" || error.$metadata?.httpStatusCode === 404) {
      console.error(`[R2] File not found: ${key}`);
      return null;
    }
    console.error(`[R2] Download error for ${key}:`, error);
    throw error;
  }
}

// Upload a buffer to R2 with a specific key (for slide images, etc.)
export async function uploadBufferToR2(
  buffer: Buffer,
  key: string,
  mimeType: string
): Promise<{ key: string; url: string }> {
  const client = getR2Client();
  
  const command = new PutObjectCommand({
    Bucket: R2_BUCKET,
    Key: key,
    Body: buffer,
    ContentType: mimeType,
  });
  
  try {
    console.log(`[R2] Uploading to key ${key} (${buffer.length} bytes, ${mimeType})`);
    await client.send(command);
    console.log(`[R2] Upload successful: ${key}`);
  } catch (err: any) {
    console.error('[R2] Buffer upload failed', {
      code: err.code,
      message: err.message,
      name: err.name,
      key,
      bucket: R2_BUCKET,
    });
    throw err;
  }
  
  const publicUrl = `${getR2PublicBaseUrl()}/${key}`;
  
  return {
    key,
    url: publicUrl,
  };
}

export async function initiateMultipartUpload(
  originalFilename: string,
  mimeType: string,
  organizationId?: number | null
): Promise<{ uploadId: string; objectKey: string }> {
  const client = getR2Client();
  const objectKey = generateMediaKey(originalFilename, organizationId);
  
  const command = new CreateMultipartUploadCommand({
    Bucket: R2_BUCKET,
    Key: objectKey,
    ContentType: mimeType,
  });
  
  const response = await client.send(command);
  if (!response.UploadId) {
    throw new Error("Failed to initiate multipart upload");
  }
  
  console.log(`[R2] Multipart upload initiated: ${objectKey} (uploadId: ${response.UploadId})`);
  return { uploadId: response.UploadId, objectKey };
}

export async function uploadPart(
  objectKey: string,
  uploadId: string,
  partNumber: number,
  body: Buffer
): Promise<{ etag: string; partNumber: number }> {
  const client = getR2Client();
  
  const command = new UploadPartCommand({
    Bucket: R2_BUCKET,
    Key: objectKey,
    UploadId: uploadId,
    PartNumber: partNumber,
    Body: body,
  });
  
  const response = await client.send(command);
  if (!response.ETag) {
    throw new Error(`Failed to upload part ${partNumber}`);
  }
  
  console.log(`[R2] Part ${partNumber} uploaded for ${objectKey} (${body.length} bytes, ETag: ${response.ETag})`);
  return { etag: response.ETag, partNumber };
}

export async function completeMultipartUpload(
  objectKey: string,
  uploadId: string,
  parts: Array<{ etag: string; partNumber: number }>
): Promise<{ key: string; url: string }> {
  const client = getR2Client();
  
  const command = new CompleteMultipartUploadCommand({
    Bucket: R2_BUCKET,
    Key: objectKey,
    UploadId: uploadId,
    MultipartUpload: {
      Parts: parts.map(p => ({
        ETag: p.etag,
        PartNumber: p.partNumber,
      })),
    },
  });
  
  await client.send(command);
  const publicUrl = `${getR2PublicBaseUrl()}/${objectKey}`;
  console.log(`[R2] Multipart upload completed: ${objectKey}`);
  return { key: objectKey, url: publicUrl };
}

export async function abortMultipartUpload(
  objectKey: string,
  uploadId: string
): Promise<void> {
  try {
    const client = getR2Client();
    const command = new AbortMultipartUploadCommand({
      Bucket: R2_BUCKET,
      Key: objectKey,
      UploadId: uploadId,
    });
    await client.send(command);
    console.log(`[R2] Multipart upload aborted: ${objectKey}`);
  } catch (err) {
    console.error(`[R2] Failed to abort multipart upload: ${objectKey}`, err);
  }
}
