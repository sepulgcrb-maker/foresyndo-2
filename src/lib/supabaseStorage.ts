import { getSupabase } from './supabase';

export type StorageBucket = 'project-documents' | 'project-images';

export const DOCUMENTS_BUCKET: StorageBucket = 'project-documents';
export const IMAGES_BUCKET: StorageBucket = 'project-images';

export interface StorageUploadResult {
  publicUrl: string;
  storagePath: string;
  bucket: StorageBucket;
  mimeType: string;
  sizeBytes: number;
}

const MIME_TO_EXT: Record<string, string> = {
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/acad': 'dwg',
  'image/vnd.dwg': 'dwg',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'text/plain': 'txt',
};

// Session-level cache to avoid re-uploading identical data URLs during sync
const dataUrlUploadCache = new Map<string, StorageUploadResult>();

function computeDataUrlCacheKey(dataUrl: string, bucket: StorageBucket): string {
  const head = dataUrl.slice(0, 64);
  const tail = dataUrl.slice(-64);
  let hash = 0;
  const sampleStep = Math.max(1, Math.floor(dataUrl.length / 200));
  for (let i = 0; i < dataUrl.length; i += sampleStep) {
    hash = (hash * 31 + dataUrl.charCodeAt(i)) | 0;
  }
  return `${bucket}:${dataUrl.length}:${hash}:${head}:${tail}`;
}

export function isDataUrl(value?: string | null): value is string {
  return typeof value === 'string' && value.startsWith('data:');
}

export function isSupabaseStorageUrl(value?: string | null): value is string {
  return (
    typeof value === 'string' &&
    value.includes('/storage/v1/object/public/')
  );
}

export function sanitizeStorageFileName(fileName: string): string {
  const trimmed = (fileName || 'file').trim();
  const lastDot = trimmed.lastIndexOf('.');
  const base = lastDot > 0 ? trimmed.slice(0, lastDot) : trimmed;
  const ext = lastDot > 0 ? trimmed.slice(lastDot + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  const cleanBase = base
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64) || 'berkas';
  return ext ? `${cleanBase}.${ext}` : cleanBase;
}

export function formatBytesSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function dataUrlToBlob(dataUrl: string): { blob: Blob; mimeType: string } | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;

    const header = dataUrl.slice(5, commaIdx); // strip "data:"
    const body = dataUrl.slice(commaIdx + 1);
    const isBase64 = header.includes(';base64');
    const mimeType = (header.split(';')[0] || 'application/octet-stream').trim().toLowerCase();

    if (isBase64) {
      const binaryStr = atob(body);
      const len = binaryStr.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      return { blob: new Blob([bytes], { type: mimeType }), mimeType };
    }

    const decoded = decodeURIComponent(body);
    return { blob: new Blob([decoded], { type: mimeType }), mimeType };
  } catch (err) {
    console.warn('[SUPABASE STORAGE] Gagal konversi data URL ke Blob:', err);
    return null;
  }
}

export function parseSupabaseStorageLocation(
  url?: string | null
): { bucket: StorageBucket; storagePath: string } | null {
  if (!url || !isSupabaseStorageUrl(url)) return null;
  try {
    const marker = '/storage/v1/object/public/';
    const idx = url.indexOf(marker);
    if (idx === -1) return null;
    const remainder = decodeURIComponent(url.slice(idx + marker.length).split('?')[0]);
    const slashIdx = remainder.indexOf('/');
    if (slashIdx === -1) return null;
    const bucket = remainder.slice(0, slashIdx) as StorageBucket;
    const storagePath = remainder.slice(slashIdx + 1);
    if ((bucket !== DOCUMENTS_BUCKET && bucket !== IMAGES_BUCKET) || !storagePath) {
      return null;
    }
    return { bucket, storagePath };
  } catch {
    return null;
  }
}

function buildStoragePath(
  folder: string | undefined,
  fileName: string | undefined,
  mimeType: string
): string {
  const cleanFolder = (folder || 'uploads')
    .toLowerCase()
    .replace(/[^a-z0-9/_-]+/g, '-')
    .replace(/^\/+|\/+$/g, '');
  const ext = MIME_TO_EXT[mimeType] || '';
  const rawName = fileName || (ext ? `berkas.${ext}` : 'berkas');
  const safeName = sanitizeStorageFileName(rawName);
  const hasExt = /\.[a-z0-9]+$/i.test(safeName);
  const finalName = hasExt || !ext ? safeName : `${safeName}.${ext}`;
  const uniquePrefix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return `${cleanFolder}/${uniquePrefix}_${finalName}`;
}

export async function uploadFileToSupabaseStorage(
  file: File | Blob,
  bucket: StorageBucket,
  options?: { folder?: string; fileName?: string; mimeType?: string }
): Promise<StorageUploadResult | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const mimeType =
    options?.mimeType ||
    file.type ||
    (bucket === IMAGES_BUCKET ? 'image/jpeg' : 'application/octet-stream');
  const sourceName =
    options?.fileName || (file instanceof File ? file.name : undefined);
  const storagePath = buildStoragePath(options?.folder, sourceName, mimeType);

  try {
    const { error } = await supabase.storage
      .from(bucket)
      .upload(storagePath, file, {
        contentType: mimeType,
        upsert: true,
        cacheControl: '3600',
      });

    if (error) {
      console.warn(
        `[SUPABASE STORAGE] Gagal unggah ke bucket "${bucket}":`,
        error.message
      );
      return null;
    }

    const { data: urlData } = supabase.storage
      .from(bucket)
      .getPublicUrl(storagePath);

    if (!urlData?.publicUrl) {
      return null;
    }

    return {
      publicUrl: urlData.publicUrl,
      storagePath,
      bucket,
      mimeType,
      sizeBytes: file.size || 0,
    };
  } catch (err: any) {
    console.warn(
      `[SUPABASE STORAGE] Error unggah ke bucket "${bucket}":`,
      err?.message || err
    );
    return null;
  }
}

export async function uploadDataUrlToSupabaseStorage(
  dataUrl: string,
  bucket: StorageBucket,
  options?: { folder?: string; fileName?: string }
): Promise<StorageUploadResult | null> {
  if (!isDataUrl(dataUrl)) return null;

  const cacheKey = computeDataUrlCacheKey(dataUrl, bucket);
  const cached = dataUrlUploadCache.get(cacheKey);
  if (cached) return cached;

  const converted = dataUrlToBlob(dataUrl);
  if (!converted) return null;

  // If SVG uploaded to project-documents (bucket may restrict image/svg+xml), skip quietly
  if (bucket === DOCUMENTS_BUCKET && converted.mimeType === 'image/svg+xml') {
    const imgResult = await uploadFileToSupabaseStorage(converted.blob, IMAGES_BUCKET, {
      folder: options?.folder || 'documents',
      fileName: options?.fileName || 'dokumen.svg',
      mimeType: converted.mimeType,
    });
    if (imgResult) {
      dataUrlUploadCache.set(cacheKey, imgResult);
    }
    return imgResult;
  }

  const result = await uploadFileToSupabaseStorage(converted.blob, bucket, {
    folder: options?.folder,
    fileName: options?.fileName,
    mimeType: converted.mimeType,
  });

  if (result) {
    dataUrlUploadCache.set(cacheKey, result);
  }
  return result;
}

export async function deleteFromSupabaseStorage(
  bucket: StorageBucket | string,
  storagePath: string
): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase || !bucket || !storagePath) return false;
  try {
    const { error } = await supabase.storage.from(bucket).remove([storagePath]);
    if (error) {
      console.warn(`[SUPABASE STORAGE] Gagal hapus file (${bucket}/${storagePath}):`, error.message);
      return false;
    }
    return true;
  } catch (err: any) {
    console.warn(`[SUPABASE STORAGE] Error hapus file:`, err?.message || err);
    return false;
  }
}
