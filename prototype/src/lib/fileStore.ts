import { get as idbGet, set as idbSet } from 'idb-keyval';
import { useEffect, useState } from 'react';
import { useAuthStore } from '../app/authStore';
import { registerOnDbReset, useDb } from '../data/db';
import type { NwdFile } from '../data/types';
import { nowStr } from './format';

export const UPLOAD_PREFIX = 'upload://';
const FILE_KEY_PREFIX = 'file:';

/** IndexedDB 반복 조회를 줄이기 위한 메모리 캐시 (DB 초기화 시 함께 비움) */
const fileUrlCache = new Map<string, string>();

registerOnDbReset(() => {
  fileUrlCache.clear();
});

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('파일을 읽지 못했습니다.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('파일을 읽지 못했습니다.'));
    reader.readAsDataURL(file);
  });
}

function measureImageDimensions(
  dataUrl: string
): Promise<{ width: number | null; height: number | null }> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || null,
        height: img.naturalHeight || null,
      });
    };
    img.onerror = () => resolve({ width: null, height: null });
    img.src = dataUrl;
  });
}

export function extractUploadFileId(path: string | null | undefined): string | null {
  const trimmed = path?.trim();
  if (!trimmed || !trimmed.startsWith(UPLOAD_PREFIX)) return null;
  const id = trimmed.slice(UPLOAD_PREFIX.length).trim();
  return id || null;
}

/**
 * 외부 요청을 막기 위해 허용된 직접 이미지 경로인지 확인 (CR-19)
 * - `/dummy/`로 시작하는 로컬 더미 이미지 경로(`..` 제외)
 * - `data:image/` 인라인 이미지 data URL
 * - `http://`, `https://`, `//` 등 외부 URL은 모두 거부
 */
export function isSafeDirectImageUrl(path: string | null | undefined): boolean {
  if (!path) return false;
  const trimmed = path.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/dummy/') && !trimmed.includes('..')) {
    return true;
  }
  return /^data:image\//i.test(trimmed);
}

/**
 * 모의 파일 업로드 저장 (기획서 3.4절·4.6절·4.7절)
 * - data URL 본문은 IndexedDB `file:{FILEID}`에 별도 저장 (nowda-admin-db에 넣지 않음)
 * - 메타데이터만 NWD_FILE 테이블에 기록
 */
export async function saveUpload(
  file: File
): Promise<{ path: string; meta: NwdFile }> {
  const dataUrl = await readFileAsDataUrl(file);
  const isImage =
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name);
  const { width, height } = isImage
    ? await measureImageDimensions(dataUrl)
    : { width: null, height: null };

  const db = useDb.getState();
  const fileId = db.nextId('F', 8);

  await idbSet(`${FILE_KEY_PREFIX}${fileId}`, dataUrl);
  fileUrlCache.set(fileId, dataUrl);

  const uploadedBy = useAuthStore.getState().session?.ADMIN_ID ?? 'system';
  const meta: NwdFile = {
    FILEID: fileId,
    FILE_NAME: file.name,
    FILE_SIZE: file.size,
    MIME_TYPE: file.type || 'application/octet-stream',
    WIDTH: width,
    HEIGHT: height,
    UPLOADED_AT: nowStr(),
    UPLOADED_BY: uploadedBy,
    USEYN: 'y',
  };

  db.insert('NWD_FILE', meta);
  return {
    path: `${UPLOAD_PREFIX}${fileId}`,
    meta,
  };
}

/**
 * 경로에서 실제 표시할 URL 조회 (CR-19 외부 요청 차단)
 * - `upload://{FILEID}` → IndexedDB `file:{FILEID}`의 data URL
 * - `/dummy/...` 또는 `data:image/...` → 그대로 반환
 * - 그 외(`http://`, `https://`, `//` 등) → `null` 반환
 */
export async function getFileDataUrl(
  path: string | null | undefined
): Promise<string | null> {
  if (!path) return null;
  const trimmed = path.trim();
  if (!trimmed) return null;

  const fileId = extractUploadFileId(trimmed);
  if (!fileId) {
    return isSafeDirectImageUrl(trimmed) ? trimmed : null;
  }

  const cached = fileUrlCache.get(fileId);
  if (cached) {
    return /^data:/i.test(cached) ? cached : null;
  }

  const stored = await idbGet<string>(`${FILE_KEY_PREFIX}${fileId}`);
  if (typeof stored === 'string' && /^data:/i.test(stored)) {
    fileUrlCache.set(fileId, stored);
    return stored;
  }
  return null;
}

/**
 * `upload://{FILEID}`, `/dummy/...`, `data:image/...`를 React에서 구독해 표시 URL 반환
 * - 허용되지 않은 외부 URL(`http://`, `https://`, `//` 등)은 `null` 반환
 */
export function useFileUrl(path: string | null | undefined): string | null {
  const resolveSync = (p: string | null | undefined): string | null => {
    if (!p) return null;
    const trimmed = p.trim();
    if (!trimmed) return null;
    const fileId = extractUploadFileId(trimmed);
    if (!fileId) {
      return isSafeDirectImageUrl(trimmed) ? trimmed : null;
    }
    const cached = fileUrlCache.get(fileId);
    return cached && /^data:/i.test(cached) ? cached : null;
  };

  const [url, setUrl] = useState<string | null>(() => resolveSync(path));

  useEffect(() => {
    const sync = resolveSync(path);
    setUrl(sync);

    const fileId = extractUploadFileId(path);
    if (!fileId || sync) return;

    let cancelled = false;
    void getFileDataUrl(path).then((resolved) => {
      if (!cancelled) {
        setUrl(resolved);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [path]);

  return url;
}
