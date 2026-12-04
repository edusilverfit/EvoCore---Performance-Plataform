import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import {
  mkdtemp,
  readFile,
  readdir,
  rm,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
      ["--format=custom", "--no-owner", "--no-acl"],
      expect.objectContaining({ windowsHide: true })
    );
    expect(mocks.listResources).toHaveBeenCalledWith(
      expect.objectContaining({ prefix: "evocore/", max_results: 500 })
    );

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
});
