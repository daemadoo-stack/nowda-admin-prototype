/**
 * 이미지 업로드 기본 허용 형식 (기획서 1.1 D-24, 4.5절, 4.6절, cmn.html CR-35)
 * - 이미지 형식 목록은 이 파일 한 곳에서만 정한다.
 * - jpg는 .jpeg 확장자와 image/jpeg MIME도 함께 허용한다(오류 문구에는 jpeg를 따로 적지 않는다).
 */
export const IMAGE_FORMATS = ['jpg', 'png', 'webp'] as const;

export type ImageFormat = (typeof IMAGE_FORMATS)[number];

const EXT_TO_MIME: Record<string, readonly string[]> = {
  jpg: ['image/jpeg', 'image/jpg'],
  jpeg: ['image/jpeg', 'image/jpg'],
  png: ['image/png'],
  webp: ['image/webp'],
  gif: ['image/gif'],
  svg: ['image/svg+xml'],
};

export function normalizeImageFormats(formats: readonly string[]): string[] {
  return formats
    .map((f) => f.replace(/^\./, '').trim().toLowerCase())
    .filter(Boolean);
}

export function getAllowedImageExtensions(formats: readonly string[]): Set<string> {
  const set = new Set<string>();
  for (const ext of normalizeImageFormats(formats)) {
    set.add(ext);
    if (ext === 'jpg') set.add('jpeg');
    if (ext === 'jpeg') set.add('jpg');
  }
  return set;
}

export function getAllowedImageMimes(formats: readonly string[]): Set<string> {
  const set = new Set<string>();
  for (const ext of getAllowedImageExtensions(formats)) {
    for (const mime of EXT_TO_MIME[ext] ?? []) {
      set.add(mime);
    }
  }
  return set;
}

export function buildImageAcceptAttr(formats: readonly string[]): string {
  return Array.from(getAllowedImageExtensions(formats))
    .map((ext) => `.${ext}`)
    .join(',');
}

function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx === -1) return '';
  return fileName.slice(idx + 1).toLowerCase();
}

/**
 * 확장자와 MIME을 함께 확인해 허용 이미지 형식인지 검사한다.
 * - 확장자와 MIME이 모두 있으면 둘 다 허용 목록에 있어야 통과한다.
 * - 둘 중 하나만 있으면 있는 쪽으로 확인한다.
 */
export function isAllowedImageFile(
  file: Pick<File, 'name' | 'type'>,
  formats: readonly string[] = IMAGE_FORMATS
): boolean {
  const allowedExtensions = getAllowedImageExtensions(formats);
  const allowedMimes = getAllowedImageMimes(formats);

  const ext = getFileExtension(file.name);
  const mime = (file.type || '').trim().toLowerCase();
  const extOk = ext !== '' && allowedExtensions.has(ext);
  const mimeOk = mime !== '' && allowedMimes.has(mime);

  if (ext && mime) return extOk && mimeOk;
  if (ext) return extOk;
  if (mime) return mimeOk;
  return false;
}

/**
 * 이미지 형식 오류 문구 (D-24, CR-35)
 * - 예: imageFormatMsg(IMAGE_FORMATS, '올릴') → "jpg, png, webp 파일만 올릴 수 있습니다."
 * - 예: imageFormatMsg(IMAGE_FORMATS, '삽입할') → "jpg, png, webp 파일만 삽입할 수 있습니다."
 */
export function imageFormatMsg(
  formats: readonly string[],
  verb: '올릴' | '삽입할'
): string {
  const list = normalizeImageFormats(formats);
  return `${list.join(', ')} 파일만 ${verb} 수 있습니다.`;
}
