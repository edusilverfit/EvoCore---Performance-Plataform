import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from "node:crypto";
import {
  appendFile,
  copyFile,
  mkdir,
  open,
  rm,
} from "node:fs/promises";
import {
  constants as fsConstants,
  createReadStream,
  createWriteStream,
} from "node:fs";
import { dirname } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const MAGIC = Buffer.from("EVOCOREBK1");
const SALT_LENGTH = 16;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const HEADER_LENGTH = MAGIC.length + SALT_LENGTH + IV_LENGTH;

export function requireBackupEncryptionKey(): string {
  const key = process.env.BACKUP_ENCRYPTION_KEY;
  if (!key || Buffer.byteLength(key) < 32) {
    throw new Error(
      "BACKUP_ENCRYPTION_KEY must be configured with at least 32 bytes."
    );
  }

  return key;
}

function createHeader(key: string) {
  const salt = randomBytes(SALT_LENGTH);
  const iv = randomBytes(IV_LENGTH);
  const header = Buffer.concat([MAGIC, salt, iv]);
  const encryptionKey = scryptSync(key, salt, 32);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey, iv);
  cipher.setAAD(header);

  return { header, cipher };
}

function createDecipher(header: Buffer, key: string) {
  if (
    header.length !== HEADER_LENGTH ||
    !header.subarray(0, MAGIC.length).equals(MAGIC)
  ) {
    throw new Error("Invalid or unsupported backup file.");
  }

  const saltStart = MAGIC.length;
  const ivStart = saltStart + SALT_LENGTH;
  const salt = header.subarray(saltStart, ivStart);
  const iv = header.subarray(ivStart);
  const encryptionKey = scryptSync(key, salt, 32);
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey, iv);
  decipher.setAAD(header);

  return decipher;
}

export function encryptBuffer(data: Buffer, key: string): Buffer {
  const { header, cipher } = createHeader(key);
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);

  return Buffer.concat([header, encrypted, cipher.getAuthTag()]);
}

export function decryptBuffer(data: Buffer, key: string): Buffer {
  if (data.length < HEADER_LENGTH + TAG_LENGTH) {
    throw new Error("Backup file is incomplete.");
  }

  const header = data.subarray(0, HEADER_LENGTH);
  const decipher = createDecipher(header, key);
  const encryptedEnd = data.length - TAG_LENGTH;
  decipher.setAuthTag(data.subarray(encryptedEnd));

  return Buffer.concat([
    decipher.update(data.subarray(HEADER_LENGTH, encryptedEnd)),
    decipher.final(),
  ]);
}

export async function encryptStreamToFile(
  source: Readable,
  destination: string,
  key: string
): Promise<void> {
  const { header, cipher } = createHeader(key);
  await mkdir(dirname(destination), { recursive: true });

  const output = createWriteStream(destination, { flags: "wx" });
  output.write(header);

  try {
    await pipeline(source, cipher, output);
    await appendFile(destination, cipher.getAuthTag());
  } catch (error) {
    await rm(destination, { force: true });
    throw error;
  }
}

export async function decryptFileToPath(
  source: string,
  destination: string,
  key: string
): Promise<void> {
  const file = await open(source, "r");
  let header: Buffer;
  let tag: Buffer;
  let fileSize: number;

  try {
    const stats = await file.stat();
    fileSize = stats.size;
    if (fileSize < HEADER_LENGTH + TAG_LENGTH) {
      throw new Error("Backup file is incomplete.");
    }

    header = Buffer.alloc(HEADER_LENGTH);
    tag = Buffer.alloc(TAG_LENGTH);
    await file.read(header, 0, HEADER_LENGTH, 0);
    await file.read(tag, 0, TAG_LENGTH, fileSize - TAG_LENGTH);
  } finally {
    await file.close();
  }

  const decipher = createDecipher(header, key);
  decipher.setAuthTag(tag);

  const temporaryPath = `${destination}.${randomBytes(6).toString("hex")}.partial`;
  await mkdir(dirname(destination), { recursive: true });

  try {
    const encryptedLength = fileSize - HEADER_LENGTH - TAG_LENGTH;
    const encryptedSource =
      encryptedLength > 0
        ? createReadStream(source, {
          start: HEADER_LENGTH,
          end: fileSize - TAG_LENGTH - 1,
        })
        : Readable.from([]);

    await pipeline(
      encryptedSource,
      decipher,
      createWriteStream(temporaryPath, { flags: "wx" })
    );

    await copyFile(
      temporaryPath,
      destination,
      fsConstants.COPYFILE_EXCL
    );
  } catch (error) {
    await rm(temporaryPath, { force: true });
    throw error;
  }

  await rm(temporaryPath, { force: true });
}
