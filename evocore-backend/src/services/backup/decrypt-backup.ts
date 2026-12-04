import "dotenv/config";
import { decryptFileToPath, requireBackupEncryptionKey } from "./backup-crypto";

const [source, destination] = process.argv.slice(2);

if (!source) {
  console.error("Usage: npm run backup:decrypt -- <encrypted-file> [output-file]");
  process.exitCode = 2;
} else {
  const outputFile = destination ?? `${source}.dump`;
  decryptFileToPath(source, outputFile, requireBackupEncryptionKey())
    .then(() => console.info(`Decrypted backup written to ${outputFile}`))
    .catch((error: unknown) => {
      console.error("Could not decrypt backup:", error);
      process.exitCode = 1;
    });
}
