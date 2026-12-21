import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { mkdtemp, readFile, readdir, rm, mkdir, utimes,
  writeFile, } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { decryptBuffer } from "./backup-crypto";
import { AutomaticBackupService } from "./automatic-backup.service";

const mocks = vi.hoisted(() => ({
  spawn: vi.fn(),
  listResources: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock("node:child_process", () => ({
  spawn: mocks.spawn,
}));

vi.mock("../../config/cloudinary", () => ({
  default: {
    api: {
      resources: mocks.listResources,
    },
  },
}));

const encryptionKey = "b".repeat(48);
let backupDirectory = "";

function makeChildProcess() {
  const child = Object.assign(new EventEmitter(), {
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    kill: vi.fn(),
    exitCode: null,
  });

  setTimeout(() => {
    child.stdout.end(Buffer.from("database archive"));
    child.stderr.end();
    child.emit("close", 0, null);
  }, 0);

  return child;
}

beforeEach(async () => {
  backupDirectory = await mkdtemp(join(tmpdir(), "evocore-backups-"));
  vi.stubEnv("BACKUP_ENCRYPTION_KEY", encryptionKey);
  vi.stubEnv("BACKUP_DIRECTORY", backupDirectory);
  vi.stubEnv("BACKUP_RETENTION_DAYS", "7");
  vi.stubEnv("DATABASE_URL", "postgresql://backup-user:secret@db.example.test:5432/evocore?sslmode=require");
  vi.stubEnv("PG_DUMP_PATH", "pg_dump");

  mocks.spawn.mockReset();
  mocks.spawn.mockImplementation(() => makeChildProcess());
  mocks.listResources.mockReset();
  mocks.listResources.mockResolvedValue({
    resources: [
      {
        asset_id: "cloudinary-asset-1",
        public_id: "evocore/student",
        resource_type: "image",
        type: "upload",
        format: "jpg",
        version: 3,
        secure_url: "https://res.cloudinary.com/example/image/upload/v3/evocore/student.jpg",
      },
    ],
  });
  mocks.fetch.mockReset();
  const image = new TextEncoder().encode("cloudinary image");
  mocks.fetch.mockResolvedValue({
    ok: true,
    status: 200,
    arrayBuffer: async () => image.buffer,
  });
  vi.stubGlobal("fetch", mocks.fetch);
});

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  if (backupDirectory) {
    await rm(backupDirectory, { recursive: true, force: true });
    backupDirectory = "";
  }
});

describe("AutomaticBackupService", () => {
  it("backs up the database and incrementally stores Cloudinary media encrypted", async () => {
    const service = new AutomaticBackupService();
    const firstRun = await service.runBackup();

    expect(decryptBuffer(await readFile(firstRun.databaseFile), encryptionKey).toString())
      .toBe("database archive");
    expect(firstRun.mediaAssetCount).toBe(1);
    expect(firstRun.mediaFilesWritten).toBe(1);
    expect(mocks.spawn).toHaveBeenCalledWith(
      "pg_dump",
      expect.arrayContaining(["--format=custom", "--no-owner", "--no-acl", "--dbname"]),
      expect.objectContaining({ windowsHide: true })
    );
    expect(mocks.listResources).toHaveBeenCalledWith(
      expect.objectContaining({ prefix: "evocore/", max_results: 500 })
    );

    const manifestDirectory = join(backupDirectory, "cloudinary", "manifests");
    const manifestFile = (await readdir(manifestDirectory)).find((file) => file.endsWith(".json"))!;
    const manifest = JSON.parse(await readFile(join(manifestDirectory, manifestFile), "utf8"));
    expect(manifest.assets[0]).toMatchObject({
      assetId: "cloudinary-asset-1",
      publicId: "evocore/student",
      resourceType: "image",
      deliveryType: "upload",
      version: 3,
      format: "jpg",
    });

    const assetDirectory = join(backupDirectory, "cloudinary", "assets");
    const assetFile = (await readdir(assetDirectory))[0];
    expect(
      decryptBuffer(
        await readFile(join(assetDirectory, assetFile)),
        encryptionKey
      ).toString()
    ).toBe("cloudinary image");

    const secondRun = await service.runBackup();
    expect(secondRun.mediaFilesWritten).toBe(0);
    expect(mocks.fetch).toHaveBeenCalledOnce();
    expect(mocks.spawn).toHaveBeenCalledTimes(2);
  });

  it("uploads encrypted database, media, and manifests when remote storage is required", async () => {
    vi.stubEnv("AWS_ENDPOINT_URL_S3", "https://storage.example.test");
    vi.stubEnv("AWS_REGION", "us-east-2");
    vi.stubEnv("AWS_ACCESS_KEY_ID", "test-access-key");
    vi.stubEnv("AWS_SECRET_ACCESS_KEY", "test-secret-key");
    vi.stubEnv("BACKUP_S3_BUCKET", "evocore-backups");
    vi.stubEnv("BACKUP_REMOTE_REQUIRED", "true");

    const remoteMethods: string[] = [];
    const cloudinaryImage = Buffer.from("cloudinary image");
    mocks.fetch.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("storage.example.test")) {
        const method = init?.method ?? "GET";
        remoteMethods.push(method);
        if (method === "GET") {
          return new Response(
            "<ListBucketResult><IsTruncated>false</IsTruncated></ListBucketResult>",
            { status: 200 }
          );
        }
        return new Response(null, { status: 200 });
      }

      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => cloudinaryImage.buffer.slice(
          cloudinaryImage.byteOffset,
          cloudinaryImage.byteOffset + cloudinaryImage.byteLength
        ),
      } as Response;
    });

    const service = new AutomaticBackupService();
    await service.runBackup();

    expect(remoteMethods.filter((method) => method === "PUT")).toHaveLength(3);
    expect(remoteMethods).toContain("GET");
  });

  it("rejects backup when encryption key is missing", async () => {
  vi.stubEnv("BACKUP_ENCRYPTION_KEY", "");

  await expect(
    new AutomaticBackupService().runBackup()
  ).rejects.toThrow();

  expect(mocks.spawn).not.toHaveBeenCalled();
});

it.each([
  ["", "DATABASE_URL ausente"],
  ["invalid-url", "DATABASE_URL inválida"],
  ["https://example.com/database", "protocolo inválido"],
  [
    "postgresql://user:secret@db.example.test/",
    "database ausente",
  ],
  [
    "postgresql:///evocore",
    "host ou usuário ausente",
  ],
])("rejects invalid database configuration: %s", async (url) => {
  vi.stubEnv("DATABASE_URL", url);

  await expect(
    new AutomaticBackupService().runBackup()
  ).rejects.toThrow();

  expect(mocks.spawn).not.toHaveBeenCalled();
});

it.each(["0", "-1", "1.5", "abc"])(
  "rejects invalid backup retention: %s",
  async (retention) => {
    vi.stubEnv("BACKUP_RETENTION_DAYS", retention);

    await expect(
      new AutomaticBackupService().runBackup()
    ).rejects.toThrow(
      "BACKUP_RETENTION_DAYS must be a positive whole number."
    );

    expect(mocks.spawn).not.toHaveBeenCalled();
  }
);

it("rejects a configured pg_dump path that does not exist", async () => {
  vi.stubEnv(
    "PG_DUMP_PATH",
    join(backupDirectory, "missing", "pg_dump")
  );

  await expect(
    new AutomaticBackupService().runBackup()
  ).rejects.toThrow(
    "PG_DUMP_PATH does not point to an existing executable."
  );

  expect(mocks.spawn).not.toHaveBeenCalled();
});

it("removes the database backup when pg_dump exits with an error", async () => {
  mocks.spawn.mockImplementationOnce(() => {
    const child = Object.assign(new EventEmitter(), {
      stdout: new PassThrough(),
      stderr: new PassThrough(),
      kill: vi.fn(),
      exitCode: null,
    });

    setTimeout(() => {
      child.stderr.write("permission denied");
      child.stdout.end();
      child.stderr.end();
      child.emit("close", 1, null);
    }, 0);

    return child;
  });

  await expect(
    new AutomaticBackupService().runBackup()
  ).rejects.toThrow(/pg_dump failed with exit code 1: permission denied/);

  const databaseDirectory = join(backupDirectory, "database");

  expect(await readdir(databaseDirectory)).toEqual([]);
});

it("rejects when pg_dump cannot be started", async () => {
  mocks.spawn.mockImplementationOnce(() => {
    const child = Object.assign(new EventEmitter(), {
      stdout: new PassThrough(),
      stderr: new PassThrough(),
      kill: vi.fn(),
      exitCode: null,
    });

    setTimeout(() => {
      child.stdout.end();
      child.stderr.end();
      child.emit("error", new Error("spawn failed"));
    }, 0);

    return child;
  });

  await expect(
    new AutomaticBackupService().runBackup()
  ).rejects.toThrow(/Could not start pg_dump/);
});

it("rejects incomplete Cloudinary asset records", async () => {
  mocks.listResources.mockResolvedValue({
    resources: [
      {
        asset_id: "asset-1",
        public_id: "evocore/asset-1",
        resource_type: "image",
        type: "upload",
        format: "jpg",
      },
    ],
  });

  await expect(
    new AutomaticBackupService().runBackup()
  ).rejects.toThrow("Cloudinary returned an incomplete asset record.");
});

it("rejects Cloudinary pagination that does not advance", async () => {
  mocks.listResources
    .mockResolvedValueOnce({
      resources: [],
      next_cursor: "cursor-1",
    })
    .mockResolvedValueOnce({
      resources: [],
      next_cursor: "cursor-1",
    });

  await expect(
    new AutomaticBackupService().runBackup()
  ).rejects.toThrow("Cloudinary pagination did not advance.");

  expect(mocks.listResources).toHaveBeenCalledTimes(2);
});

it("rejects invalid Cloudinary media URLs", async () => {
  mocks.listResources.mockResolvedValue({
    resources: [
      {
        asset_id: "asset-invalid",
        public_id: "evocore/asset-invalid",
        resource_type: "image",
        type: "upload",
        format: "jpg",
        version: 1,
        secure_url: "http://example.com/image.jpg",
      },
    ],
  });

  await expect(
    new AutomaticBackupService().runBackup()
  ).rejects.toThrow("Cloudinary returned an invalid media URL.");
});

it("rejects failed Cloudinary media downloads", async () => {
  mocks.fetch.mockResolvedValue({
    ok: false,
    status: 503,
    arrayBuffer: async () => new ArrayBuffer(0),
  });

  await expect(
    new AutomaticBackupService().runBackup()
  ).rejects.toThrow(
    "Cloudinary media download failed with HTTP 503."
  );
});

it("removes expired database backups and manifests", async () => {
  const databaseDirectory = join(backupDirectory, "database");
  const manifestDirectory = join(
    backupDirectory,
    "cloudinary",
    "manifests"
  );

  await mkdir(databaseDirectory, { recursive: true });
  await mkdir(manifestDirectory, { recursive: true });

  const oldDatabaseFile = join(databaseDirectory, "old-backup.enc");
  const oldManifestFile = join(manifestDirectory, "old-manifest.json");

  await writeFile(oldDatabaseFile, "old backup");
 await writeFile(oldManifestFile, JSON.stringify({ assets: [] }));

  const oldDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);

  await utimes(oldDatabaseFile, oldDate, oldDate);
  await utimes(oldManifestFile, oldDate, oldDate);

  await new AutomaticBackupService().runBackup();

  expect(await readdir(databaseDirectory)).not.toContain("old-backup.enc");
  expect(await readdir(manifestDirectory)).not.toContain("old-manifest.json");
});

it("removes encrypted media files that are not referenced by manifests", async () => {
  const assetDirectory = join(
    backupDirectory,
    "cloudinary",
    "assets"
  );

  await mkdir(assetDirectory, { recursive: true });

  const orphanFile = join(assetDirectory, "orphan.enc");

  await writeFile(orphanFile, "orphan media");

  await new AutomaticBackupService().runBackup();

  expect(await readdir(assetDirectory)).not.toContain("orphan.enc");
});

it("uses default PostgreSQL connection settings when optional values are absent", async () => {
  vi.stubEnv(
    "DATABASE_URL",
    "postgresql://backup-user:secret@db.example.test/evocore"
  );

  await new AutomaticBackupService().runBackup();

  expect(mocks.spawn).toHaveBeenCalledWith(
    "pg_dump",
    expect.any(Array),
    expect.objectContaining({
      env: expect.objectContaining({
        PGPASSWORD: "secret",
        PGCONNECT_TIMEOUT: "30",
      }),
    })
  );
});

it("decodes PostgreSQL connection credentials and options", async () => {
  vi.stubEnv(
    "DATABASE_URL",
    "postgresql://backup%40user:p%40ss%3Aword@db.example.test:5433/evocore?sslmode=disable&options=--search_path%3Devocore"
  );

  await new AutomaticBackupService().runBackup();

  expect(mocks.spawn).toHaveBeenCalledWith(
    "pg_dump",
    expect.arrayContaining([
      "--format=custom",
      "--no-owner",
      "--no-acl",
      "--dbname",
      expect.stringContaining("postgresql://backup%40user@db.example.test:5433/evocore?sslmode=disable&options=--search_path%3Devocore"),
    ]),
    expect.objectContaining({
      env: expect.objectContaining({
        PGPASSWORD: "p@ss:word",
        PGCONNECT_TIMEOUT: "30",
      }),

    })
  );
});

it.each(["stdout", "stderr"] as const)(
  "rejects when pg_dump does not provide %s",
  async (missingStream) => {
    const child = Object.assign(new EventEmitter(), {
      stdout: missingStream === "stdout" ? null : new PassThrough(),
      stderr: missingStream === "stderr" ? null : new PassThrough(),
      kill: vi.fn(),
      exitCode: null,
    });

    mocks.spawn.mockReturnValueOnce(child);

    await expect(
      new AutomaticBackupService().runBackup()
    ).rejects.toThrow(
      "pg_dump did not provide the expected output streams."
    );

    expect(child.kill).toHaveBeenCalledOnce();
  }
);

it.skipIf(process.platform !== "win32")(
  "selects the highest installed PostgreSQL version automatically",
  async () => {
    vi.stubEnv("PG_DUMP_PATH", "");

    const postgresDirectory = join(
      backupDirectory,
      "PostgreSQL"
    );

    const versions = ["15", "16", "17"];

    for (const version of versions) {
      const binDirectory = join(
        postgresDirectory,
        version,
        "bin"
      );

      await mkdir(binDirectory, { recursive: true });

      await writeFile(
        join(binDirectory, "pg_dump.exe"),
        "mock executable"
      );
    }

    vi.stubEnv("ProgramFiles", backupDirectory);

    await new AutomaticBackupService().runBackup();

    expect(mocks.spawn).toHaveBeenCalledWith(
      join(postgresDirectory, "17", "bin", "pg_dump.exe"),
      expect.any(Array),
      expect.any(Object)
    );
  }
);

it("falls back to pg_dump when no PostgreSQL installation is found", async () => {
  vi.stubEnv("PG_DUMP_PATH", "");
  vi.stubEnv(
    "ProgramFiles",
    join(backupDirectory, "nonexistent-program-files")
  );

  await new AutomaticBackupService().runBackup();

  expect(mocks.spawn).toHaveBeenCalledWith(
    "pg_dump",
    expect.any(Array),
    expect.any(Object)
  );
});

it("handles an empty Cloudinary resources response", async () => {
  mocks.listResources.mockResolvedValue({});

  const result = await new AutomaticBackupService().runBackup();

  expect(result.mediaAssetCount).toBe(0);
  expect(result.mediaFilesWritten).toBe(0);
});

it("ignores directories when removing expired backup files", async () => {
  const databaseDirectory = join(backupDirectory, "database");

  await mkdir(join(databaseDirectory, "nested-directory"), {
    recursive: true,
  });

  await new AutomaticBackupService().runBackup();

  expect(
    await readdir(databaseDirectory)
  ).toContain("nested-directory");
});

it("ignores non-JSON files when cleaning media manifests", async () => {
  const manifestDirectory = join(
    backupDirectory,
    "cloudinary",
    "manifests"
  );

  await mkdir(manifestDirectory, { recursive: true });

  await writeFile(
    join(manifestDirectory, "temporary.txt"),
    "temporary file"
  );

  await new AutomaticBackupService().runBackup();

  expect(await readdir(manifestDirectory)).toContain("temporary.txt");
});

it("reports the signal when pg_dump is terminated", async () => {
  mocks.spawn.mockImplementationOnce(() => {
    const child = Object.assign(new EventEmitter(), {
      stdout: new PassThrough(),
      stderr: new PassThrough(),
      kill: vi.fn(),
      exitCode: null,
    });

    setTimeout(() => {
      child.stdout.end();
      child.stderr.end();
      child.emit("close", null, "SIGTERM");
    }, 0);

    return child;
  });

  await expect(
    new AutomaticBackupService().runBackup()
  ).rejects.toThrow(/pg_dump failed \(SIGTERM\)/);
});
});
