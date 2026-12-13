import { supabase } from "@/lib/supabase/client";

export type EvidenceBucket = "citizen-evidence" | "completion-evidence" | "emergency-evidence";

const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);
const MAX_BYTES = 5 * 1024 * 1024;

export async function uploadBase64Evidence(
  bucket: EvidenceBucket,
  fileName: string,
  mimeType: string,
  contentBase64: string
): Promise<{ storage_bucket: EvidenceBucket; storage_path: string }> {
  const normalizedMime = mimeType || "image/png";
  if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
    throw new Error("Unsupported file type. Only PNG, JPEG, WEBP, and GIF images are allowed.");
  }

  const rawB64 = contentBase64.includes(",") ? contentBase64.split(",")[1] : contentBase64;
  const binStr = atob(rawB64);
  if (binStr.length > MAX_BYTES) {
    throw new Error("Evidence file exceeds 5 MB limit.");
  }

  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }

  const ext = (fileName.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "png";
  const storagePath = `evidence/${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${ext}`;

  const { error } = await supabase.storage.from(bucket).upload(storagePath, bytes, {
    contentType: normalizedMime,
    upsert: false,
  });
  if (error) {
    throw new Error(`Storage upload failed: ${error.message}`);
  }

  return { storage_bucket: bucket, storage_path: storagePath };
}

export async function getSignedEvidenceUrl(bucket: string, path: string): Promise<string> {
  if (!path) return "";
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) return "";
  return data.signedUrl;
}
