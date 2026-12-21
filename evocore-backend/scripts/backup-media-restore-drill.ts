import { createHash, randomUUID } from "node:crypto";
import { PassThrough } from "node:stream";
import cloudinary from "../src/config/cloudinary";
import { decryptBuffer, requireBackupEncryptionKey } from "../src/services/backup/backup-crypto";
import {
  downloadRemoteBackupObject,
  listRemoteBackupObjects,
} from "../src/services/backup/backup-remote-storage";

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

function sha256(data: Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

async function uploadTemporaryAsset(
  bytes: Buffer,
  publicId: string,
  resourceType: string,
  deliveryType: string
): Promise<{ secureUrl: string }> {
  return new Promise((resolve, reject) => {
    const upload = cloudinary.uploader.upload_stream(
      {
        public_id: publicId,
        resource_type: resourceType as "image",
        type: deliveryType as "upload",
        overwrite: false,
        unique_filename: false,
        use_filename: false,
      },
      (error, result) => {
        if (error || !result?.secure_url) {
          reject(error ?? new Error("Cloudinary did not return a secure URL."));
          return;
        }
        resolve({ secureUrl: result.secure_url });
      }
    );
    const source = new PassThrough();
    source.end(bytes);
    source.pipe(upload);
  });
}

async function main(): Promise<void> {
  const encryptionKey = requireBackupEncryptionKey();
  const runId = randomUUID();
  const temporaryAssets: Array<{
    publicId: string;
    resourceType: string;
    deliveryType: string;
  }> = [];

  const manifests = await listRemoteBackupObjects();
  if (manifests.length === 0) {
    throw new Error("No remote Cloudinary media manifests were found.");
  }
  manifests.sort((a, b) => Date.parse(b.lastModified) - Date.parse(a.lastModified));
  const latest = manifests[0];
  const manifestBytes = await downloadRemoteBackupObject(latest.key);
  const manifest = JSON.parse(manifestBytes.toString("utf8")) as MediaManifest;
  if (!Array.isArray(manifest.assets)) {
    throw new Error("The latest remote media manifest has no valid assets array.");
  }

  let verified = 0;
  try {
    for (const asset of manifest.assets) {
      if (
        !asset.fileName ||
        !asset.publicId?.startsWith("evocore/") ||
        asset.resourceType !== "image" ||
        asset.deliveryType !== "upload"
      ) {
        throw new Error("Manifest contains unsupported or unsafe Cloudinary restore metadata.");
      }

      const objectKey = `evocore-backups/cloudinary/assets/${asset.fileName}`;
      const encrypted = await downloadRemoteBackupObject(objectKey);
      const plaintext = decryptBuffer(encrypted, encryptionKey);
      const expectedHash = sha256(plaintext);
      const temporaryPublicId = `evocore-drill/${runId}/${asset.publicId.slice("evocore/".length)}`;

      const uploaded = await uploadTemporaryAsset(
        plaintext,
        temporaryPublicId,
        asset.resourceType,
        asset.deliveryType
      );
      temporaryAssets.push({
        publicId: temporaryPublicId,
        resourceType: asset.resourceType,
        deliveryType: asset.deliveryType,
      });

      const downloaded = await fetch(uploaded.secureUrl, {
        signal: AbortSignal.timeout(60_000),
      });
      if (!downloaded.ok) {
        throw new Error(`Temporary Cloudinary asset verification failed with HTTP ${downloaded.status}.`);
      }
      const restoredBytes = Buffer.from(await downloaded.arrayBuffer());
      if (sha256(restoredBytes) !== expectedHash) {
        throw new Error(`Restored media hash mismatch for ${asset.publicId}.`);
      }
      verified += 1;
    }
  } finally {
    const cleanup = await Promise.allSettled(
      temporaryAssets.map((asset) =>
        cloudinary.uploader.destroy(asset.publicId, {
          resource_type: asset.resourceType as "image",
          type: asset.deliveryType as "upload",
          invalidate: true,
        })
      )
    );
    const cleanupFailures = cleanup.filter((result) => result.status === "rejected");
    if (cleanupFailures.length > 0) {
      console.error(`[restore-drill] ${cleanupFailures.length} temporary Cloudinary assets could not be removed; inspect the evocore-drill/${runId}/ prefix.`);
      throw new Error("Restore drill cleanup was incomplete.");
    }
  }

  console.info(
    `[restore-drill] VERIFIED: ${verified} Cloudinary assets downloaded, decrypted, re-uploaded to an isolated temporary prefix, hash-checked, and cleaned up. Manifest: ${latest.key}.`
  );
}

main().catch((error: unknown) => {
  console.error("[restore-drill] FAILED:", error);
  process.exitCode = 1;
});
