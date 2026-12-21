import { createHash, createHmac } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, readdir, stat } from "node:fs/promises";
import { basename, join, sep } from "node:path";

interface StorageConfig {
  endpoint: URL;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

function readStorageConfig(): StorageConfig | null {
  const required = [
    "AWS_ENDPOINT_URL_S3",
    "AWS_REGION",
    "AWS_ACCESS_KEY_ID",
    "AWS_SECRET_ACCESS_KEY",
    "BACKUP_S3_BUCKET",
  ] as const;
  const values = required.map((key) => process.env[key]?.trim() ?? "");
  const configured = values.filter(Boolean).length;
  const requiredRemote = process.env.BACKUP_REMOTE_REQUIRED?.toLowerCase() === "true";

  if (configured === 0 && !requiredRemote) return null;
  if (configured !== required.length) {
    throw new Error("Remote backup storage is partially configured; configure all AWS_* values and BACKUP_S3_BUCKET.");
  }

  let endpoint: URL;
  try {
    endpoint = new URL(values[0]);
  } catch {
    throw new Error("AWS_ENDPOINT_URL_S3 must be a valid URL.");
  }
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
    throw new Error("AWS_ENDPOINT_URL_S3 must be an HTTPS endpoint without credentials, query, or fragment.");
  }
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(values[4])) {
    throw new Error("BACKUP_S3_BUCKET must be a valid S3 bucket name.");
  }

  return {
    endpoint,
    region: values[1],
    accessKeyId: values[2],
    secretAccessKey: values[3],
    bucket: values[4],
  };
}

function awsEncode(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function sha256(value: Buffer | string): string {
  return createHash("sha256").update(value).digest("hex");
}

function hmac(key: Buffer | string, value: string): Buffer {
  return createHmac("sha256", key).update(value).digest();
}

function signingKey(secret: string, date: string, region: string): Buffer {
  const dateKey = hmac(`AWS4${secret}`, date);
  const regionKey = hmac(dateKey, region);
  const serviceKey = hmac(regionKey, "s3");
  return hmac(serviceKey, "aws4_request");
}

function encodeObjectPath(key: string): string {
  return key.split("/").map(awsEncode).join("/");
}

async function hashFile(path: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest("hex");
}

async function signedRequest(
  config: StorageConfig,
  method: "PUT" | "GET" | "DELETE",
  objectKey: string,
  options: { filePath?: string; query?: Record<string, string> } = {}
): Promise<Response> {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = options.filePath ? await hashFile(options.filePath) : sha256("");
  const path = objectKey
    ? `/${awsEncode(config.bucket)}/${encodeObjectPath(objectKey)}`
    : `/${awsEncode(config.bucket)}`;
  const queryEntries = Object.entries(options.query ?? {})
    .map(([key, value]) => [awsEncode(key), awsEncode(value)] as const)
    .sort(([a], [b]) => a.localeCompare(b));
  const canonicalQuery = queryEntries.map(([key, value]) => `${key}=${value}`).join("&");
  const url = new URL(config.endpoint.toString());
  url.pathname = `${url.pathname.replace(/\/$/, "")}${path}`;
  url.search = canonicalQuery;

  const canonicalHeaders = [
    `host:${url.host.toLowerCase()}\n`,
    `x-amz-content-sha256:${payloadHash}\n`,
    `x-amz-date:${amzDate}\n`,
  ].join("");
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = [
    method,
    url.pathname,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");
  const scope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    sha256(canonicalRequest),
  ].join("\n");
  const signature = createHmac("sha256", signingKey(config.secretAccessKey, dateStamp, config.region))
    .update(stringToSign)
    .digest("hex");
  const authorization = `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const headers: Record<string, string> = {
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    Authorization: authorization,
  };
  if (options.filePath) {
    headers["Content-Type"] = "application/octet-stream";
    headers["Content-Length"] = String((await stat(options.filePath)).size);
  }

  const body = options.filePath ? createReadStream(options.filePath) : undefined;
  const response = await fetch(url, {
    method,
    headers,
    body: body as BodyInit | null | undefined,
    ...(body ? { duplex: "half" } as RequestInit : {}),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) {
    const details = (await response.text()).slice(0, 500);
    throw new Error(`Remote backup storage returned HTTP ${response.status}: ${details}`);
  }
  return response;
}

function decodeXml(value: string): string {
  return value.replace(/&amp;/g, "&").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}

async function listRemoteObjects(config: StorageConfig, prefix: string) {
  const objects: Array<{ key: string; lastModified: string }> = [];
  let continuationToken: string | undefined;
  do {
    const query: Record<string, string> = { "list-type": "2", prefix };
    if (continuationToken) query["continuation-token"] = continuationToken;
    const response = await signedRequest(config, "GET", "", { query });
    const xml = await response.text();
    for (const match of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const key = match[1].match(/<Key>([\s\S]*?)<\/Key>/)?.[1];
      const lastModified = match[1].match(/<LastModified>([\s\S]*?)<\/LastModified>/)?.[1];
      if (key && lastModified) objects.push({ key: decodeXml(key), lastModified });
    }
    const truncated = xml.match(/<IsTruncated>(true|false)<\/IsTruncated>/)?.[1] === "true";
    continuationToken = truncated
      ? decodeXml(xml.match(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/)?.[1] ?? "")
      : undefined;
    if (truncated && !continuationToken) throw new Error("Remote storage pagination omitted its continuation token.");
  } while (continuationToken);
  return objects;
}

async function collectFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isFile()) files.push(path);
    else if (entry.isDirectory()) files.push(...await collectFiles(path));
  }
  return files;
}

export async function syncBackupFilesToRemote(
  rootDirectory: string,
  databaseFile: string,
  retentionDays: number
): Promise<{ enabled: boolean; uploaded: number; deleted: number }> {
  const config = readStorageConfig();
  if (!config) return { enabled: false, uploaded: 0, deleted: 0 };

  const prefix = "evocore-backups/";
  const assetDirectory = join(rootDirectory, "cloudinary", "assets");
  const manifestDirectory = join(rootDirectory, "cloudinary", "manifests");
  const assets = await collectFiles(assetDirectory);
  const manifests = await collectFiles(manifestDirectory);
  const referencedMedia = new Set<string>();
  for (const manifestPath of manifests) {
    const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as {
      assets?: Array<{ fileName?: string }>;
    };
    for (const asset of manifest.assets ?? []) {
      if (asset.fileName) referencedMedia.add(`${prefix}cloudinary/assets/${basename(asset.fileName)}`);
    }
  }

  const files = [databaseFile, ...assets, ...manifests];
  let uploaded = 0;
  for (const file of files) {
    const category = file.includes(`${sep}database${sep}`)
      ? "database"
      : file.includes(`${sep}assets${sep}`)
        ? "cloudinary/assets"
        : "cloudinary/manifests";
    const key = `${prefix}${category}/${basename(file)}`;
    await signedRequest(config, "PUT", key, { filePath: file });
    uploaded += 1;
  }

  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  const remoteObjects = await listRemoteObjects(config, prefix);
  let deleted = 0;
  for (const object of remoteObjects) {
    const modifiedAt = Date.parse(object.lastModified);
    const isReferencedMedia = object.key.startsWith(`${prefix}cloudinary/assets/`) && referencedMedia.has(object.key);
    if (!isReferencedMedia && Number.isFinite(modifiedAt) && modifiedAt < cutoff) {
      await signedRequest(config, "DELETE", object.key);
      deleted += 1;
    }
  }

  return { enabled: true, uploaded, deleted };
}


/**
 * Read-only restore-drill access to remote backup objects.
 * This deliberately exposes GET/list only; it cannot mutate or delete backups.
 */
export async function listRemoteBackupObjects(
  prefix = "evocore-backups/cloudinary/manifests/"
): Promise<Array<{ key: string; lastModified: string }>> {
  const config = readStorageConfig();
  if (!config) throw new Error("Remote backup storage is not configured.");
  return listRemoteObjects(config, prefix);
}

export async function downloadRemoteBackupObject(objectKey: string): Promise<Buffer> {
  const config = readStorageConfig();
  if (!config) throw new Error("Remote backup storage is not configured.");
  if (!objectKey.startsWith("evocore-backups/")) {
    throw new Error("Refusing to read an object outside the EvoCore backup prefix.");
  }
  const response = await signedRequest(config, "GET", objectKey);
  return Buffer.from(await response.arrayBuffer());
}
