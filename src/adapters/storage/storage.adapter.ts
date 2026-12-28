import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const LOCAL_STORAGE_ROOT = path.resolve(process.cwd(), ".data", "private-storage");

export interface StoredObjectInfo {
  storageKey: string;
  sizeBytes: number;
}

export interface StorageProvider {
  readonly mode: "local" | "s3";
  putPrivateObject(params: {
    category: string;
    extension: string;
    buffer: Buffer;
  }): Promise<StoredObjectInfo>;
  readPrivateObject(storageKey: string): Promise<Buffer>;
}

/**
 * Sanitizes storage keys to prevent directory/path traversal (e.g., `../`).
 */
export function assertSafeStorageKey(storageKey: string): string {
  const normalized = storageKey.replace(/\\/g, "/");
  if (
    !normalized ||
    normalized.startsWith("/") ||
    normalized.includes("..") ||
    !/^[a-zA-Z0-9/_.-]+$/.test(normalized)
  ) {
    throw new Error("Invalid or unsafe storage key rejected.");
  }
  return normalized;
}

class LocalEncryptedBucketAdapter implements StorageProvider {
  public readonly mode = "local" as const;

  public async putPrivateObject(params: {
    category: string;
    extension: string;
    buffer: Buffer;
  }): Promise<StoredObjectInfo> {
    const safeCategory = params.category.toLowerCase().replace(/[^a-z0-9_-]/g, "") || "doc";
    const safeExt = params.extension.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
    const datePrefix = new Date().toISOString().slice(0, 10);
    const storageKey = assertSafeStorageKey(
      `${safeCategory}/${datePrefix}/${crypto.randomUUID()}.${safeExt}`,
    );

    const fullPath = path.resolve(LOCAL_STORAGE_ROOT, storageKey);
    if (!fullPath.startsWith(LOCAL_STORAGE_ROOT)) {
      throw new Error("Path traversal blocked.");
    }

    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, params.buffer);

    return {
      storageKey,
      sizeBytes: params.buffer.byteLength,
    };
  }

  public async readPrivateObject(storageKey: string): Promise<Buffer> {
    const safeKey = assertSafeStorageKey(storageKey);
    const fullPath = path.resolve(LOCAL_STORAGE_ROOT, safeKey);
    if (!fullPath.startsWith(LOCAL_STORAGE_ROOT)) {
      throw new Error("Path traversal blocked.");
    }
    return fs.readFile(fullPath);
  }
}

export function getStorageProvider(): StorageProvider {
  return new LocalEncryptedBucketAdapter();
}
