import { DeleteOutlined, InboxOutlined, WarningOutlined } from '@ant-design/icons';
import { Button, Upload } from 'antd';
import type { UploadProps } from 'antd';
import { useMemo, useState } from 'react';
import { getMessageApi } from '../app/unsaved';
import { useDb } from '../data/db';
import { extractUploadFileId, saveUpload } from '../lib/fileStore';
import { fmtDateTime } from '../lib/format';
import {
  buildImageAcceptAttr,
  IMAGE_FORMATS,
  imageFormatMsg,
  isAllowedImageFile,
  normalizeImageFormats,
} from '../lib/imageFormats';
import { StoredImage } from './StoredImage';

export type ImageRecommend = {
  width: number;
  height: number;
  note?: string;
};

export type ImageUploadProps = {
  value: string | null;
  onChange: (value: string | null) => void;
  accept?: readonly string[];
  maxSizeMB?: number;
  recommend?: ImageRecommend;
  disabled?: boolean;
  status?: 'error';
};

function formatFileSize(bytes: number | null | undefined): string {
  if (bytes == null || Number.isNaN(bytes)) return '-';
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) {
    const kb = bytes / 1024;
    return kb >= 100 ? `${Math.round(kb)}KB` : `${Number(kb.toFixed(1))}KB`;
  }
  const mb = bytes / (1024 * 1024);
  return `${Number(mb.toFixed(2))}MB`;
}

/**
 * 모의 이미지 업로드 컴포넌트 (기획서 4.6절·4.7절, D-24)
 * - antd Upload.Dragger (끌어 놓기·클릭)
 * - 형식·용량 위반은 거부, 권장 크기 불일치는 노란 경고만 표시(저장은 허용)
 */
export function ImageUpload({
  value,
  onChange,
  accept = IMAGE_FORMATS,
  maxSizeMB = 5,
  recommend,
  disabled = false,
  status,
}: ImageUploadProps) {
  const files = useDb((s) => s.tables.NWD_FILE);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const normalizedAccept = useMemo(() => normalizeImageFormats(accept), [accept]);
  const acceptAttr = useMemo(() => buildImageAcceptAttr(accept), [accept]);

  const fileId = extractUploadFileId(value);
  const fileMeta = useMemo(
    () => (fileId ? files.find((f) => f.FILEID === fileId) ?? null : null),
    [fileId, files]
  );

  const displayName = useMemo(() => {
    if (!value) return '';
    if (fileMeta) return fileMeta.FILE_NAME;
    if (fileId) return fileId;
    const parts = value.split('/');
    return parts[parts.length - 1] || value;
  }, [value, fileMeta, fileId]);

  const displaySize = fileMeta ? formatFileSize(fileMeta.FILE_SIZE) : '-';
  const displayUploadedAt = fileMeta ? fmtDateTime(fileMeta.UPLOADED_AT) : '-';

  const dimensionWarning = useMemo(() => {
    if (!value || !recommend || !fileMeta) return null;
    if (fileMeta.WIDTH == null || fileMeta.HEIGHT == null) return null;
    if (fileMeta.WIDTH !== recommend.width || fileMeta.HEIGHT !== recommend.height) {
      return `권장 크기와 다릅니다(실제 ${fileMeta.WIDTH}×${fileMeta.HEIGHT}px).`;
    }
    return null;
  }, [value, recommend, fileMeta]);

  const handleBeforeUpload: UploadProps['beforeUpload'] = (rawFile) => {
    if (disabled) return Upload.LIST_IGNORE;

    if (!isAllowedImageFile(rawFile, accept)) {
      const msg = imageFormatMsg(accept, '올릴');
      setUploadError(msg);
      getMessageApi().error(msg);
      return Upload.LIST_IGNORE;
    }

    const maxBytes = maxSizeMB * 1024 * 1024;
    if (rawFile.size > maxBytes) {
      const msg = `${maxSizeMB}MB 이하 파일만 올릴 수 있습니다.`;
      setUploadError(msg);
      getMessageApi().error(msg);
      return Upload.LIST_IGNORE;
    }

    setUploadError(null);
    setUploading(true);
    void saveUpload(rawFile)
      .then(({ path }) => {
        onChange(path);
      })
      .catch(() => {
        const msg = '파일을 저장하지 못했습니다.';
        setUploadError(msg);
        getMessageApi().error(msg);
      })
      .finally(() => {
        setUploading(false);
      });

    return Upload.LIST_IGNORE;
  };

  const handleRemove = () => {
    if (disabled) return;
    setUploadError(null);
    onChange(null);
  };

  return (
    <div className="image-upload-wrap">
      <Upload.Dragger
        accept={acceptAttr}
        multiple={false}
        showUploadList={false}
        disabled={disabled || uploading}
        beforeUpload={handleBeforeUpload}
        className={`image-upload-dragger${status === 'error' ? ' is-error' : ''}`}
      >
        <p className="image-upload-dragger-icon">
          <InboxOutlined />
        </p>
        <p className="image-upload-dragger-text">
          {uploading ? '파일을 저장하는 중...' : '이미지를 끌어 놓거나 클릭해 선택하세요'}
        </p>
        <p className="image-upload-dragger-hint">
          {recommend
            ? `권장 크기 ${recommend.width}×${recommend.height}px`
            : `${normalizedAccept.join(', ')} · 최대 ${maxSizeMB}MB`}
          {recommend?.note ? ` · ${recommend.note}` : ''}
        </p>
      </Upload.Dragger>

      {uploadError && (
        <div className="image-upload-error" role="alert">
          {uploadError}
        </div>
      )}

      {value && (
        <div className="image-upload-preview-card">
          <StoredImage
            src={value}
            alt={displayName || '업로드 이미지'}
            width={136}
            height={84}
            className="image-upload-thumb"
          />
          <div className="image-upload-meta">
            <div className="image-upload-filename" title={displayName}>
              {displayName}
            </div>
            <div className="image-upload-submeta">
              {displaySize} · {displayUploadedAt}
            </div>
            {!disabled && (
              <div className="image-upload-actions">
                <Button
                  size="small"
                  icon={<DeleteOutlined />}
                  onClick={handleRemove}
                >
                  삭제
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {dimensionWarning && (
        <div className="image-upload-warn" role="status">
          <WarningOutlined />
          <span>{dimensionWarning}</span>
        </div>
      )}
    </div>
  );
}
