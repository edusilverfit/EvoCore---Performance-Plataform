import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { syncBackupFilesToRemote } from "./backup-remote-storage";

let root = "";
let databaseFile = "";

function configureStorage() {
  vi.stubEnv("AWS_ENDPOINT_URL_S3", "https://storage.example.test");
  vi.stubEnv("AWS_REGION", "us-east-2");
  vi.stubEnv("AWS_ACCESS_KEY_ID", "test-access-key");
  vi.stubEnv("AWS_SECRET_ACCESS_KEY", "test-secret-key");
  vi.stubEnv("BACKUP_S3_BUCKET", "evocore-backups");
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "evocore-remote-backup-"));
  databaseFile = join(root, "database", "latest.dump.enc");
  await mkdir(join(root, "database"), { recursive: true });
  await mkdir(join(root, "cloudinary", "assets"), { recursive: true });
  await mkdir(join(root, "cloudinary", "manifests"), { recursive: true });
  await writeFile(databaseFile, "encrypted database bytes");
  await writeFile(join(root, "cloudinary", "assets", "student.enc"), "encrypted media bytes");
  await writeFile(
    join(root, "cloudinary", "manifests", "snapshot.json"),
    JSON.stringify({ assets: [{ fileName: "student.enc" }] })
  );
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  if (root) await rm(root, { recursive: true, force: true });
});

describe("syncBackupFilesToRemote", () => {
  it("does not require remote storage unless explicitly configured as required", async () => {
    const result = await syncBackupFilesToRemote(root, databaseFile, 7);
    expect(result).toEqual({ enabled: false, uploaded: 0, deleted: 0 });
  });

  it("fails closed when remote storage configuration is incomplete", async () => {
    vi.stubEnv("AWS_ENDPOINT_URL_S3", "https://storage.example.test");
    vi.stubEnv("BACKUP_REMOTE_REQUIRED", "true");
    await expect(syncBackupFilesToRemote(root, databaseFile, 7))
      .rejects.toThrow("Remote backup storage is partially configured");
  });

  it("uploads encrypted files and prunes expired objects without deleting retained media", async () => {
    configureStorage();
    const oldDate = "2026-12-01T00:00:00.000Z";
    const listXml = `<?xml version="1.0"?><ListBucketResult>
      <IsTruncated>false</IsTruncated>
      <Contents><Key>evocore-backups/database/expired.dump.enc</Key><LastModified>${oldDate}</LastModified></Contents>
      <Contents><Key>evocore-backups/cloudinary/assets/student.enc</Key><LastModified>${oldDate}</LastModified></Contents>
      <Contents><Key>evocore-backups/cloudinary/assets/orphan.enc</Key><LastModified>${oldDate}</LastModified></Contents>
    </ListBucketResult>`;
    const calls: Array<{ method: string; url: string; headers: Headers }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push({ method, url, headers: new Headers(init?.headers) });
      if (method === "GET") return new Response(listXml, { status: 200 });
      return new Response(null, { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await syncBackupFilesToRemote(root, databaseFile, 7);

    expect(result.enabled).toBe(true);
    expect(result.uploaded).toBe(3);
    expect(result.deleted).toBe(2);
    expect(calls.filter((call) => call.method === "PUT")).toHaveLength(3);
    expect(calls.filter((call) => call.method === "DELETE").map((call) => call.url))
      .toEqual(expect.arrayContaining([
        expect.stringContaining("expired.dump.enc"),
        expect.stringContaining("orphan.enc"),
      ]));
    expect(calls.some((call) => call.method === "DELETE" && call.url.includes("student.enc"))).toBe(false);
    expect(calls.every((call) => call.headers.has("authorization"))).toBe(true);
    expect(calls.every((call) => call.headers.has("x-amz-content-sha256"))).toBe(true);
  });
});
