import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { NodeHttpHandler } from "@smithy/node-http-handler";
import { randomUUID } from "crypto";
import https from "https";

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
    
    const httpsAgent = new https.Agent({
      rejectUnauthorized: true,
      minVersion: "TLSv1.2",
    });
    
    r2Client = new S3Client({
      region: "auto",
      endpoint,
      credentials: {
        accessKeyId: R2_ACCESS_KEY_ID.trim(),
        secretAccessKey: R2_SECRET_ACCESS_KEY.trim(),
      },
      forcePathStyle: true,
      requestHandler: new NodeHttpHandler({
        httpsAgent,
        connectionTimeout: 30000,
        socketTimeout: 60000,
      }),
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
  
  await client.send(command);
  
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
