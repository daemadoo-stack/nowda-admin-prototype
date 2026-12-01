import { DownloadOutlined, UploadOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useRef, useState } from 'react';
import {
  COUPON_FILE_EXT_MSG,
  getFileExtension,
  readFirstColumn,
  writeTemplate,
} from '../../lib/excel';
import { fmtNumber } from '../../lib/format';
import {
  COUPON_FILE_MAX_COUNT,
  COUPON_FILE_MAX_MSG,
  COUPON_TEMPLATE_FILE_NAME,
  type CouponUploadResult,
} from './couponRepo';

export type CouponCodeUploadProps = {
  result: CouponUploadResult | null;
  onChange: (next: CouponUploadResult | null) => void;
  existingCodes: ReadonlySet<string>;
  canEdit: boolean;
  validationError?: string;
  fileError: string | null;
  onFileErrorChange: (error: string | null) => void;
};

const TEMPLATE_SAMPLE_ROWS: Array<Array<string>> = [
  ['SAMPLE-0001'],
  ['SAMPLE-0002'],
  ['SAMPLE-0003'],
];

/**
 * 개별 쿠폰번호 파일 업로드 부품 (기획서 6.8절, ptn.html PTN-04 #14~#17, T12)
 * - [양식 다운]: exceljs로 쿠폰번호_업로드_양식.xlsx 내려받기 (사유 입력 없음)
 * - [쿠폰번호 파일 업로드]: xlsx·csv·txt 1개, 최대 10,000건, 중복·기등록 제외 요약 표시
 * - 수정 권한이 없으면 버튼을 숨긴다.
 */
export function CouponCodeUpload({
  result,
  onChange,
  existingCodes,
  canEdit,
  validationError,
  fileError,
  onFileErrorChange,
}: CouponCodeUploadProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [reading, setReading] = useState(false);

  const handleDownloadTemplate = async () => {
    if (!canEdit || downloading) return;
    setDownloading(true);
    try {
      await writeTemplate(
        COUPON_TEMPLATE_FILE_NAME,
        '쿠폰번호',
        ['쿠폰번호'],
        TEMPLATE_SAMPLE_ROWS
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // 같은 파일을 다시 선택해도 onChange가 발생하도록 초기화
    e.target.value = '';
    if (!file || !canEdit) return;

    const ext = getFileExtension(file.name);
    if (ext !== 'xlsx' && ext !== 'csv' && ext !== 'txt') {
      onFileErrorChange(COUPON_FILE_EXT_MSG);
      return;
    }

    setReading(true);
    try {
      const rawCodes = await readFirstColumn(file, '쿠폰번호');

      if (rawCodes.length > COUPON_FILE_MAX_COUNT) {
        onFileErrorChange(COUPON_FILE_MAX_MSG);
        return;
      }

      const uniqueInFile: string[] = [];
      const seen = new Set<string>();
      for (const code of rawCodes) {
        if (!seen.has(code)) {
          seen.add(code);
          uniqueInFile.push(code);
        }
      }

      let existingExcluded = 0;
      const remainingCodes: string[] = [];
      for (const code of uniqueInFile) {
        if (existingCodes.has(code)) {
          existingExcluded += 1;
        } else {
          remainingCodes.push(code);
        }
      }

      onFileErrorChange(null);
      onChange({
        fileName: file.name,
        totalRead: rawCodes.length,
        uniqueCount: uniqueInFile.length,
        existingExcluded,
        remainingCodes,
      });
    } catch (err) {
      const msg =
        err instanceof Error && err.message === COUPON_FILE_EXT_MSG
          ? COUPON_FILE_EXT_MSG
          : '파일을 읽을 수 없습니다. 파일 형식을 확인하세요.';
      onFileErrorChange(msg);
    } finally {
      setReading(false);
    }
  };

  const summaryText = result
    ? `총 ${fmtNumber(result.totalRead)}건 / 중복 제거 후 ${fmtNumber(result.uniqueCount)}건${
        result.existingExcluded > 0
          ? ` (이미 등록된 번호 ${fmtNumber(result.existingExcluded)}건 제외)`
          : ''
      }`
    : null;

  return (
    <div className="coupon-upload-wrap">
      {canEdit ? (
        <div className="coupon-upload-actions">
          <Button
            icon={<DownloadOutlined />}
            loading={downloading}
            onClick={() => void handleDownloadTemplate()}
          >
            양식 다운
          </Button>
          <Button
            icon={<UploadOutlined />}
            loading={reading}
            onClick={() => fileInputRef.current?.click()}
          >
            쿠폰번호 파일 업로드
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.csv,.txt"
            aria-label="쿠폰번호 파일 선택"
            onChange={(e) => void handleFileChange(e)}
            style={{ display: 'none' }}
          />
        </div>
      ) : (
        <span className="sys-form-help">-</span>
      )}

      {result && summaryText && (
        <div className="coupon-upload-result" role="status">
          <span className="coupon-upload-filename">{result.fileName}</span>
          <span className="coupon-upload-sep"> · </span>
          <span>{summaryText}</span>
        </div>
      )}

      {validationError && (
        <div className="sys-form-error" role="alert">
          {validationError}
        </div>
      )}

      {fileError && (
        <div className="sys-form-error" role="alert">
          {fileError}
        </div>
      )}

      {canEdit && (
        <div className="sys-form-help">
          xlsx(첫 시트 A열)·csv(첫 칸)·txt(각 줄), 한 번에 10,000건까지 올릴 수 있습니다.
        </div>
      )}
    </div>
  );
}
