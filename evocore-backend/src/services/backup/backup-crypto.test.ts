import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  decryptBuffer,
  decryptFileToPath,
  encryptBuffer,
  encryptStreamToFile,
} from "./backup-crypto";
import { Readable } from "node:stream";

const encryptionKey = "a".repeat(48);
let temporaryDirectory = "";

afterEach(async () => {
  if (temporaryDirectory) {
    await rm(temporaryDirectory, { recursive: true, force: true });
    temporaryDirectory = "";
  }
});

describe("backup encryption", () => {
  it("encrypts data and rejects tampered backup files", () => {
    const source = Buffer.from("sensitive database contents");
    const encrypted = encryptBuffer(source, encryptionKey);

    expect(encrypted.includes(source)).toBe(false);
    expect(decryptBuffer(encrypted, encryptionKey)).toEqual(source);

    const tampered = Buffer.from(encrypted);
    tampered[tampered.length - 1] ^= 0xff;
    expect(() => decryptBuffer(tampered, encryptionKey)).toThrow();
  });

  it("streams encrypted backups and decrypts them to a file", async () => {
    temporaryDirectory = await mkdtemp(join(tmpdir(), "evocore-backup-"));
    const source = Buffer.from("large database archive");
    const encryptedPath = join(temporaryDirectory, "database.dump.enc");
    const decryptedPath = join(temporaryDirectory, "database.dump");

    await encryptStreamToFile(
      Readable.from([source]),
      encryptedPath,
      encryptionKey
    );
    await decryptFileToPath(encryptedPath, decryptedPath, encryptionKey);

    expect(await readFile(decryptedPath)).toEqual(source);
  });
});
