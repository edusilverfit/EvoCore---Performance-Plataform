import { Readable } from "node:stream";
import {
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  decryptBuffer,
  decryptFileToPath,
  encryptBuffer,
  encryptStreamToFile,
  requireBackupEncryptionKey,
} from "./backup-crypto";

const KEY = "a".repeat(48);

describe("backup-crypto", () => {
  let temporaryDirectory: string;
  let originalEncryptionKey: string | undefined;

  beforeEach(async () => {
    originalEncryptionKey = process.env.BACKUP_ENCRYPTION_KEY;
    process.env.BACKUP_ENCRYPTION_KEY = KEY;

    temporaryDirectory = await mkdtemp(
      join(tmpdir(), "evocore-backup-crypto-")
    );
  });

  afterEach(async () => {
    if (originalEncryptionKey === undefined) {
      delete process.env.BACKUP_ENCRYPTION_KEY;
    } else {
      process.env.BACKUP_ENCRYPTION_KEY = originalEncryptionKey;
    }

    await rm(temporaryDirectory, {
      recursive: true,
      force: true,
    });
  });

  describe("requireBackupEncryptionKey", () => {
    it("returns the configured encryption key", () => {
      expect(requireBackupEncryptionKey()).toBe(KEY);
    });

    it("rejects when the encryption key is missing", () => {
      delete process.env.BACKUP_ENCRYPTION_KEY;

      expect(() => requireBackupEncryptionKey()).toThrow(
        "BACKUP_ENCRYPTION_KEY must be configured with at least 32 bytes."
      );
    });

    it("rejects when the encryption key has fewer than 32 bytes", () => {
      process.env.BACKUP_ENCRYPTION_KEY = "short-key";

      expect(() => requireBackupEncryptionKey()).toThrow(
        "BACKUP_ENCRYPTION_KEY must be configured with at least 32 bytes."
      );
    });
  });

  describe("encryptBuffer and decryptBuffer", () => {
    it("encrypts and decrypts a buffer successfully", () => {
      const original = Buffer.from("EvoCore backup content");

      const encrypted = encryptBuffer(original, KEY);
      const decrypted = decryptBuffer(encrypted, KEY);

      expect(encrypted).not.toEqual(original);
      expect(decrypted).toEqual(original);
    });

    it("supports empty buffers", () => {
      const original = Buffer.alloc(0);

      const encrypted = encryptBuffer(original, KEY);
      const decrypted = decryptBuffer(encrypted, KEY);

      expect(decrypted).toEqual(original);
    });

    it("rejects incomplete backup files", () => {
      expect(() =>
        decryptBuffer(Buffer.from("incomplete"), KEY)
      ).toThrow("Backup file is incomplete.");
    });

    it("rejects files with an invalid header", () => {
      const encrypted = encryptBuffer(
        Buffer.from("backup content"),
        KEY
      );

      encrypted[0] = 0;

      expect(() => decryptBuffer(encrypted, KEY)).toThrow(
        "Invalid or unsupported backup file."
      );
    });

    it("rejects files with an invalid authentication tag", () => {
      const encrypted = encryptBuffer(
        Buffer.from("backup content"),
        KEY
      );

      encrypted[encrypted.length - 1] ^= 1;

      expect(() => decryptBuffer(encrypted, KEY)).toThrow();
    });

    it("rejects decryption with an incorrect key", () => {
      const encrypted = encryptBuffer(
        Buffer.from("backup content"),
        KEY
      );

      expect(() =>
        decryptBuffer(encrypted, "b".repeat(48))
      ).toThrow();
    });
  });

  describe("encryptStreamToFile", () => {
    it("encrypts a stream and writes the encrypted file", async () => {
      const destination = join(
        temporaryDirectory,
        "nested",
        "backup.enc"
      );

      const original = Buffer.from("Streaming backup content");

      await encryptStreamToFile(
        Readable.from([original]),
        destination,
        KEY
      );

      const encrypted = await readFile(destination);

      expect(decryptBuffer(encrypted, KEY)).toEqual(original);
    });

    it("supports empty streams", async () => {
      const destination = join(
        temporaryDirectory,
        "empty.enc"
      );

      await encryptStreamToFile(
        Readable.from([]),
        destination,
        KEY
      );

      const encrypted = await readFile(destination);

      expect(decryptBuffer(encrypted, KEY)).toEqual(Buffer.alloc(0));
    });

    it("removes the destination when stream encryption fails", async () => {
      const destination = join(
        temporaryDirectory,
        "failed.enc"
      );

      const failingSource = Readable.from(
        (async function* () {
          yield Buffer.from("partial content");
          throw new Error("Stream failure");
        })()
      );

      await expect(
        encryptStreamToFile(failingSource, destination, KEY)
      ).rejects.toThrow("Stream failure");

      await expect(readFile(destination)).rejects.toThrow();
    });
  });

  describe("decryptFileToPath", () => {
    it("decrypts an encrypted file to the destination", async () => {
      const source = join(temporaryDirectory, "backup.enc");
      const destination = join(
        temporaryDirectory,
        "restored",
        "backup.sql"
      );

      const original = Buffer.from("Database backup content");

      await writeFile(source, encryptBuffer(original, KEY));

      await decryptFileToPath(source, destination, KEY);

      expect(await readFile(destination)).toEqual(original);
    });

    it("decrypts files containing an empty payload", async () => {
      const source = join(temporaryDirectory, "empty.enc");
      const destination = join(
        temporaryDirectory,
        "restored-empty.sql"
      );

      await writeFile(
        source,
        encryptBuffer(Buffer.alloc(0), KEY)
      );

      await decryptFileToPath(source, destination, KEY);

      expect(await readFile(destination)).toEqual(Buffer.alloc(0));
    });

    it("rejects incomplete encrypted files", async () => {
      const source = join(temporaryDirectory, "incomplete.enc");
      const destination = join(temporaryDirectory, "restored.sql");

      await writeFile(source, Buffer.from("incomplete"));

      await expect(
        decryptFileToPath(source, destination, KEY)
      ).rejects.toThrow("Backup file is incomplete.");
    });

    it("rejects files with an invalid header", async () => {
      const source = join(temporaryDirectory, "invalid.enc");
      const destination = join(temporaryDirectory, "restored.sql");

      const encrypted = encryptBuffer(
        Buffer.from("backup content"),
        KEY
      );

      encrypted[0] = 0;

      await writeFile(source, encrypted);

      await expect(
        decryptFileToPath(source, destination, KEY)
      ).rejects.toThrow("Invalid or unsupported backup file.");
    });

    it("removes the temporary file when authentication fails", async () => {
      const source = join(temporaryDirectory, "corrupted.enc");
      const destination = join(temporaryDirectory, "restored.sql");

      const encrypted = encryptBuffer(
        Buffer.from("backup content"),
        KEY
      );

      encrypted[encrypted.length - 1] ^= 1;

      await writeFile(source, encrypted);

      await expect(
        decryptFileToPath(source, destination, KEY)
      ).rejects.toThrow();

      expect(await readdir(temporaryDirectory)).toEqual([
        "corrupted.enc",
      ]);
    });

    it("does not overwrite an existing destination", async () => {
      const source = join(temporaryDirectory, "backup.enc");
      const destination = join(temporaryDirectory, "existing.sql");

      const original = Buffer.from("original content");
      const existing = Buffer.from("existing destination");

      await writeFile(source, encryptBuffer(original, KEY));
      await writeFile(destination, existing);

      await expect(
        decryptFileToPath(source, destination, KEY)
      ).rejects.toThrow();

      expect(await readFile(destination)).toEqual(existing);

      const files = await readdir(temporaryDirectory);

      expect(files.some((file) => file.endsWith(".partial"))).toBe(
        false
      );
    });
  });
});