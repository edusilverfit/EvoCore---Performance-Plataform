import { spawn } from "node:child_process";
import {
  existsSync,
  readdirSync,
} from "node:fs";
import {
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { createHash, randomBytes } from "node:crypto";
import { join, resolve } from "node:path";
import { encryptBuffer, encryptStreamToFile, requireBackupEncryptionKey } from "./backup-crypto";
import cloudinary from "../../config/cloudinary";
import { syncBackupFilesToRemote } from "./backup-remote-storage";

interface CloudinaryAsset {
  asset_id: string;
  public_id: string;
  resource_type: string;
  type: string;
  format: string;
  secure_url: string;
  version: number;
}

interface MediaManifest {
  createdAt: string;
  assets: Array<{
    assetId: string;
    publicId: string;
    resourceType: string;
    deliveryType: string;
    version: number;
    format: string;
    fileName: string;
  }>;
}

interface BackupResult {
  databaseFile: string;
  mediaAssetCount: number;
  mediaFilesWritten: number;
}

function timestampForFile(date: Date): string {
  return `${date.toISOString().replace(/[:.]/g, "-")}-${randomBytes(3).toString("hex")}`;
}

function resolvePgDumpExecutable(): string {
  const configuredPath = process.env.PG_DUMP_PATH;
  if (configuredPath) {
    if (
      (configuredPath.includes("\\") || configuredPath.includes("/")) &&
      !existsSync(configuredPath)
    ) {
      throw new Error("PG_DUMP_PATH does not point to an existing executable.");
    }
    return configuredPath;
  }

  if (process.platform === "win32") {
    const programFiles = process.env.ProgramFiles ?? "C:\\Program Files";
    const postgresDirectory = join(programFiles, "PostgreSQL");
    if (existsSync(postgresDirectory)) {
      const candidates = readdirSync(postgresDirectory, {
        withFileTypes: true,
      })
        .filter((entry) => entry.isDirectory())
        .map((entry) => join(postgresDirectory, entry.name, "bin", "pg_dump.exe"))
        .filter(existsSync)
        .sort((left, right) => right.localeCompare(left, undefined, { numeric: true }));

      if (candidates.length > 0) return candidates[0];
    }
  }

  return "pg_dump";
}

interface PgDumpConnection {
  connectionString: string;
  environment: NodeJS.ProcessEnv;
}

function createPgDumpConnection(): PgDumpConnection {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL must be configured to create database backups.");
  }

  let databaseUrl: URL;
  try {
    databaseUrl = new URL(connectionString);
  } catch {
    throw new Error("DATABASE_URL is not a valid PostgreSQL connection URL.");
  }

  if (
    databaseUrl.protocol !== "postgres:" &&
    databaseUrl.protocol !== "postgresql:"
  ) {
    throw new Error("DATABASE_URL must use the PostgreSQL protocol.");
  }

  const database = decodeURIComponent(databaseUrl.pathname.replace(/^\/+/, ""));
  if (!database || !databaseUrl.hostname || !databaseUrl.username) {
    throw new Error("DATABASE_URL is missing the database, host, or username.");
  }

  // Keep Neon-specific startup options in the connection URI. PGOPTIONS is
  // reserved for libpq command-line settings (-c key=value), and assigning
  // Neon proxy options there makes PostgreSQL reject them as server parameters.
  if (!databaseUrl.searchParams.has("sslmode")) {
    databaseUrl.searchParams.set("sslmode", "require");
  }
  const password = decodeURIComponent(databaseUrl.password);
  databaseUrl.password = "";

  return {
    connectionString: databaseUrl.toString(),
    environment: {
      ...process.env,
      PGPASSWORD: password,
      PGCONNECT_TIMEOUT: "30",
    },
  };
}

async function waitForProcess(
  child: ReturnType<typeof spawn>,
  getErrorOutput: () => string
): Promise<void> {
  await new Promise<void>((resolvePromise, rejectPromise) => {
    child.once("error", () => {
      rejectPromise(
        new Error("Could not start pg_dump. Install PostgreSQL client tools or set PG_DUMP_PATH.")
      );
    });
    child.once("close", (code, signal) => {
      if (code === 0) {
        resolvePromise();
        return;
      }

      const details = getErrorOutput().trim();
      rejectPromise(
        new Error(
          `pg_dump failed${signal ? ` (${signal})` : ` with exit code ${code}`}${details ? `: ${details}` : "."}`
        )
      );
    });
  });
}

async function createDatabaseBackup(
  destination: string,
  encryptionKey: string
): Promise<void> {
  const connection = createPgDumpConnection();
  const child = spawn(
    resolvePgDumpExecutable(),
    ["--format=custom", "--no-owner", "--no-acl", "--dbname", connection.connectionString],
    {
      env: connection.environment,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    }
  );

  if (!child.stdout || !child.stderr) {
    child.kill();
    throw new Error("pg_dump did not provide the expected output streams.");
  }

  let errorOutput = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk: string) => {
    errorOutput = `${errorOutput}${chunk}`.slice(-8192);
  });

  const results = await Promise.allSettled([
    encryptStreamToFile(child.stdout, destination, encryptionKey),
    waitForProcess(child, () => errorOutput),
  ]);
  const failure = results.find(
    (result): result is PromiseRejectedResult => result.status === "rejected"
  );

  if (failure) {
    child.kill();
    await rm(destination, { force: true });
    throw failure.reason;
  }
}

async function listCloudinaryAssets(): Promise<CloudinaryAsset[]> {
  const assets: CloudinaryAsset[] = [];
  let cursor: string | undefined;

  do {
    const result = await cloudinary.api.resources({
      resource_type: "image",
      type: "upload",
      prefix: "evocore/",
      max_results: 500,
      next_cursor: cursor,
    });

    for (const asset of result.resources ?? []) {
      if (
        typeof asset.asset_id !== "string" ||
        typeof asset.public_id !== "string" ||
        typeof asset.resource_type !== "string" ||
        typeof asset.type !== "string" ||
        typeof asset.secure_url !== "string" ||
        typeof asset.version !== "number" ||
        typeof asset.format !== "string"
      ) {
        throw new Error("Cloudinary returned an incomplete asset record.");
      }

      assets.push(asset as CloudinaryAsset);
    }

    if (result.next_cursor && result.next_cursor === cursor) {
      throw new Error("Cloudinary pagination did not advance.");
    }
    cursor = result.next_cursor;
  } while (cursor);

  return assets;
}

function assetFileName(asset: CloudinaryAsset): string {
  const id = createHash("sha256")
    .update(`${asset.asset_id}:${asset.version}`)
    .digest("hex");
  return `${id}.enc`;
}

async function downloadCloudinaryAsset(
  asset: CloudinaryAsset,
  destination: string,
  encryptionKey: string
): Promise<void> {
  const url = new URL(asset.secure_url);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".cloudinary.com")) {
    throw new Error("Cloudinary returned an invalid media URL.");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Cloudinary media download failed with HTTP ${response.status}.`);
    }

    const data = Buffer.from(await response.arrayBuffer());
    await writeFile(destination, encryptBuffer(data, encryptionKey), {
      flag: "wx",
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function readLatestManifest(
  directory: string
): Promise<MediaManifest | null> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
      .map(async (entry) => ({
        path: join(directory, entry.name),
        modifiedAt: (await stat(join(directory, entry.name))).mtimeMs,
      }))
  );
  files.sort((left, right) => right.modifiedAt - left.modifiedAt);

  if (files.length === 0) return null;
  return JSON.parse(await readFile(files[0].path, "utf8")) as MediaManifest;
}

async function createMediaManifest(
  assets: CloudinaryAsset[],
  manifestDirectory: string,
  assetDirectory: string,
  encryptionKey: string,
  createdAt: Date
): Promise<{ assetCount: number; filesWritten: number }> {
  const previousManifest = await readLatestManifest(manifestDirectory);
  const previouslySaved = new Set(
    previousManifest?.assets.map(
      (asset) => `${asset.assetId}:${asset.version}:${asset.fileName}`
    ) ?? []
  );
  const manifest: MediaManifest = {
    createdAt: createdAt.toISOString(),
    assets: [],
  };
  let filesWritten = 0;

  for (const asset of assets) {
    const fileName = assetFileName(asset);
    const targetPath = join(assetDirectory, fileName);
    const alreadySaved = previouslySaved.has(
      `${asset.asset_id}:${asset.version}:${fileName}`
    );

    if (!alreadySaved || !existsSync(targetPath)) {
      await downloadCloudinaryAsset(asset, targetPath, encryptionKey);
      filesWritten += 1;
    }

    manifest.assets.push({
      assetId: asset.asset_id,
      publicId: asset.public_id,
      resourceType: asset.resource_type,
      deliveryType: asset.type,
      version: asset.version,
      format: asset.format,
      fileName,
    });
  }

  const manifestPath = join(
    manifestDirectory,
    `${timestampForFile(createdAt)}.json`
  );
  const temporaryPath = `${manifestPath}.partial`;
  await writeFile(temporaryPath, JSON.stringify(manifest), { flag: "wx" });
  await rename(temporaryPath, manifestPath);

  return { assetCount: assets.length, filesWritten };
}

async function removeExpiredFiles(
  directory: string,
  cutoff: number
): Promise<void> {
  const entries = await readdir(directory, { withFileTypes: true });

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const filePath = join(directory, entry.name);
    if ((await stat(filePath)).mtimeMs < cutoff) {
      await rm(filePath);
    }
  }
}

async function removeUnreferencedMedia(
  manifestDirectory: string,
  assetDirectory: string
): Promise<void> {
  const entries = await readdir(manifestDirectory, { withFileTypes: true });
  const referencedFiles = new Set<string>();

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
    const manifest = JSON.parse(
      await readFile(join(manifestDirectory, entry.name), "utf8")
    ) as MediaManifest;
    for (const asset of manifest.assets) referencedFiles.add(asset.fileName);
  }

  const assets = await readdir(assetDirectory, { withFileTypes: true });
  for (const asset of assets) {
    if (
      asset.isFile() &&
      asset.name.endsWith(".enc") &&
      !referencedFiles.has(asset.name)
    ) {
      await rm(join(assetDirectory, asset.name));
    }
  }
}

export class AutomaticBackupService {
  async runBackup(): Promise<BackupResult> {
    const encryptionKey = requireBackupEncryptionKey();
    const retentionDays = Number(process.env.BACKUP_RETENTION_DAYS ?? "7");
    if (!Number.isInteger(retentionDays) || retentionDays < 1) {
      throw new Error("BACKUP_RETENTION_DAYS must be a positive whole number.");
    }

    const rootDirectory = resolve(
      process.cwd(),
      process.env.BACKUP_DIRECTORY ?? "backups"
    );
    const databaseDirectory = join(rootDirectory, "database");
    const manifestDirectory = join(rootDirectory, "cloudinary", "manifests");
    const assetDirectory = join(rootDirectory, "cloudinary", "assets");
    await Promise.all([
      mkdir(databaseDirectory, { recursive: true }),
      mkdir(manifestDirectory, { recursive: true }),
      mkdir(assetDirectory, { recursive: true }),
    ]);

    const timestamp = new Date();
    const databaseFile = join(
      databaseDirectory,
      `${timestampForFile(timestamp)}.dump.enc`
    );
    await createDatabaseBackup(databaseFile, encryptionKey);

    const assets = await listCloudinaryAssets();
    const mediaResult = await createMediaManifest(
      assets,
      manifestDirectory,
      assetDirectory,
      encryptionKey,
      timestamp
    );

    const remoteResult = await syncBackupFilesToRemote(
      rootDirectory,
      databaseFile,
      retentionDays
    );
    if (remoteResult.enabled) {
      console.info(
        `[backup] Remote backup sync completed: ${remoteResult.uploaded} uploaded, ${remoteResult.deleted} expired objects deleted.`
      );
    }

    const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
    await removeExpiredFiles(databaseDirectory, cutoff);
    await removeExpiredFiles(manifestDirectory, cutoff);
    await removeUnreferencedMedia(manifestDirectory, assetDirectory);

    return {
      databaseFile,
      mediaAssetCount: mediaResult.assetCount,
      mediaFilesWritten: mediaResult.filesWritten,
    };
  }
}
