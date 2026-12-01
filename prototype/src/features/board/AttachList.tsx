import { PaperClipOutlined } from '@ant-design/icons';
import { Button, Upload, type UploadProps } from 'antd';
import { useState } from 'react';
import { getMessageApi } from '../../app/unsaved';
import { getFileDataUrl } from '../../lib/fileStore';

export const ALLOWED_ATTACH_EXTS = [
  'pdf',
  'hwp',
  'hwpx',
  'docx',
  'xlsx',
  'pptx',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'zip',
] as const;

const ALLOWED_EXT_SET = new Set<string>(ALLOWED_ATTACH_EXTS);
const ATTACH_ACCEPT_ATTR = ALLOWED_ATTACH_EXTS.map((ext) => `.${ext}`).join(',');
const MAX_ATTACH_FILE_BYTES = 10 * 1024 * 1024; // 10MB

export const ATTACH_FORMAT_ERR_MSG =
  '올릴 수 없는 파일 형식입니다. (pdf, hwp, hwpx, docx, xlsx, pptx, jpg, jpeg, png, webp, zip)';
export const ATTACH_SIZE_ERR_MSG = '파일 하나는 10MB까지 올릴 수 있습니다.';

export type AttachDraftItem =
  | {
      kind: 'existing';
      localKey: string;
      attachId: string;
      filePath: string;
      fileName: string;
      fileSize: number;
      sortOrder: number;
    }
  | {
      kind: 'pending';
      localKey: string;
      file: File;
      fileName: string;
      fileSize: number;
    };

function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx < 0 || idx === fileName.length - 1) return '';
  return fileName.slice(idx + 1).toLowerCase();
}

function formatAttachSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return '1 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  const mb = bytes / (1024 * 1024);
  return `${Number(mb.toFixed(2))} MB`;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  const header = commaIdx >= 0 ? dataUrl.slice(0, commaIdx) : '';
  const body = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const mimeMatch = /data:([^;]+);/i.exec(header);
  const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
  const binary = window.atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function triggerAnchorDownload(href: string, fileName: string): void {
  const a = document.createElement('a');
  a.href = href;
  a.download = fileName;
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export type AttachListProps = {
  items: readonly AttachDraftItem[];
  maxCount: number;
  disabled?: boolean;
  onAddFiles: (files: File[]) => void;
  onRemove: (localKey: string) => void;
};

/**
 * BRD-04 게시글 첨부파일 목록·추가·내려받기 (기획서 6.18절, brd.html BRD-04 #12~#14·#21·#22)
 */
export function AttachList({
  items,
  maxCount,
  disabled = false,
  onAddFiles,
  onRemove,
}: AttachListProps) {
  const [uploadError, setUploadError] = useState<string | null>(null);

  const isFull = items.length >= maxCount;
  const maxCountMsg = `첨부파일은 ${maxCount}개까지 올릴 수 있습니다.`;

  const handleBeforeUpload: UploadProps['beforeUpload'] = (rawFile, fileList) => {
    if (disabled) return Upload.LIST_IGNORE;

    // multiple 선택 시 antd Upload가 파일마다 beforeUpload를 호출하므로 첫 파일에서만 일괄 처리
    if (fileList && fileList.length > 0) {
      const first = fileList[0];
      if (rawFile !== first && rawFile.uid !== first.uid) {
        return Upload.LIST_IGNORE;
      }
    }

    const batch: File[] =
      fileList && fileList.length > 0 ? (fileList as unknown as File[]) : [rawFile];

    const validFiles: File[] = [];
    let formatRejected = false;
    let sizeRejected = false;

    for (const file of batch) {
      const ext = getFileExtension(file.name);
      if (!ext || !ALLOWED_EXT_SET.has(ext)) {
        formatRejected = true;
        continue;
      }
      if (file.size > MAX_ATTACH_FILE_BYTES) {
        sizeRejected = true;
        continue;
      }
      validFiles.push(file);
    }

    const remaining = Math.max(0, maxCount - items.length);
    const accepted = validFiles.slice(0, remaining);
    const overflow = validFiles.length > remaining;

    if (accepted.length > 0) {
      onAddFiles(accepted);
    }

    if (formatRejected) {
      setUploadError(ATTACH_FORMAT_ERR_MSG);
      getMessageApi().error(ATTACH_FORMAT_ERR_MSG);
    } else if (sizeRejected) {
      setUploadError(ATTACH_SIZE_ERR_MSG);
      getMessageApi().error(ATTACH_SIZE_ERR_MSG);
    } else if (overflow) {
      setUploadError(null);
      getMessageApi().warning(maxCountMsg);
    } else {
      setUploadError(null);
    }

    return Upload.LIST_IGNORE;
  };

  const handleDownload = async (item: AttachDraftItem) => {
    try {
      if (item.kind === 'pending') {
        const objectUrl = URL.createObjectURL(item.file);
        triggerAnchorDownload(objectUrl, item.fileName);
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        return;
      }

      if (item.filePath.startsWith('/dummy/') && !item.filePath.includes('..')) {
        triggerAnchorDownload(item.filePath, item.fileName);
        return;
      }

      if (item.filePath.startsWith('upload://')) {
        const dataUrl = await getFileDataUrl(item.filePath);
        if (!dataUrl) {
          getMessageApi().error('첨부파일을 찾을 수 없습니다.');
          return;
        }
        const blob = dataUrlToBlob(dataUrl);
        const objectUrl = URL.createObjectURL(blob);
        triggerAnchorDownload(objectUrl, item.fileName);
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        return;
      }

      getMessageApi().error('허용되지 않은 파일 경로입니다.');
    } catch {
      getMessageApi().error('첨부파일을 내려받지 못했습니다.');
    }
  };

  return (
    <div className="brd-attach-wrap">
      <div className="brd-attach-header">
        <span className="brd-attach-counter">
          {items.length} / 최대 {maxCount}개
        </span>
        {!disabled && (
          <div className="brd-attach-controls">
            <Upload
              multiple
              accept={ATTACH_ACCEPT_ATTR}
              showUploadList={false}
              disabled={isFull}
              beforeUpload={handleBeforeUpload}
            >
              <Button size="small" icon={<PaperClipOutlined />} disabled={isFull}>
                파일 추가
              </Button>
            </Upload>
            {isFull && <span className="brd-attach-limit-note">{maxCountMsg}</span>}
          </div>
        )}
      </div>

      {uploadError && (
        <div className="sys-form-error" role="alert">
          {uploadError}
        </div>
      )}

      {items.length > 0 && (
        <table className="brd-attach-table">
          <tbody>
            {items.map((item) => (
              <tr key={item.localKey}>
                <td className="brd-attach-name-col">
                  <button
                    type="button"
                    className="brd-attach-link"
                    onClick={() => void handleDownload(item)}
                  >
                    {item.fileName}
                  </button>
                </td>
                <td className="brd-attach-size-col">{formatAttachSize(item.fileSize)}</td>
                {!disabled && (
                  <td className="brd-attach-action-col">
                    <Button
                      size="small"
                      onClick={() => {
                        setUploadError(null);
                        onRemove(item.localKey);
                      }}
                    >
                      삭제
                    </Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
