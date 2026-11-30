import { DatePicker } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';

export type YmdRangeInputProps = {
  start: string | null;
  end: string | null;
  onChange: (start: string | null, end: string | null) => void;
  disabled?: boolean;
  startError?: string | null;
  endError?: string | null;
  error?: string | null;
  startLabel?: string;
  endLabel?: string;
  startId?: string;
  endId?: string;
};

export const YMD_ORDER_ERROR_MSG = '종료일은 시작일보다 빠를 수 없습니다.';

function parseYmd(val: string | null | undefined): Dayjs | null {
  if (!val) return null;
  const cleaned = val.replace(/\D/g, '');
  if (cleaned.length !== 8) return null;
  const d = dayjs(cleaned, 'YYYYMMDD', true);
  return d.isValid() ? d : null;
}

/** 시작일 > 종료일 여부 판별 */
export function isYmdRangeReversed(
  start: string | null | undefined,
  end: string | null | undefined
): boolean {
  if (!start || !end) return false;
  const s = start.replace(/\D/g, '');
  const e = end.replace(/\D/g, '');
  if (s.length !== 8 || e.length !== 8) return false;
  return s > e;
}

/**
 * 시작일·종료일 입력 부품 (기획서 4.5절 CR-03, 4.6절)
 * - 화면 표시 YYYY-MM-DD, 값 YYYYMMDD
 * - 시작 > 종료면 아래 빨간 글자 "종료일은 시작일보다 빠를 수 없습니다."
 */
export function YmdRangeInput({
  start,
  end,
  onChange,
  disabled = false,
  startError,
  endError,
  error,
  startLabel = '시작일',
  endLabel = '종료일',
  startId,
  endId,
}: YmdRangeInputProps) {
  const startDay = parseYmd(start);
  const endDay = parseYmd(end);
  const reversed = isYmdRangeReversed(start, end);

  const handleStartChange = (d: Dayjs | null) => {
    onChange(d ? d.format('YYYYMMDD') : null, end);
  };

  const handleEndChange = (d: Dayjs | null) => {
    onChange(start, d ? d.format('YYYYMMDD') : null);
  };

  const startInvalid = reversed || Boolean(startError) || Boolean(error);
  const endInvalid = reversed || Boolean(endError) || Boolean(error);

  return (
    <div className="ymd-range-wrap">
      <div className="ymd-range-inputs">
        <div className="ymd-range-cell">
          <DatePicker
            id={startId}
            aria-label={startLabel}
            format="YYYY-MM-DD"
            placeholder="시작일"
            value={startDay}
            onChange={handleStartChange}
            disabled={disabled}
            status={startInvalid ? 'error' : undefined}
            style={{ width: 140 }}
          />
          {startError && !reversed && (
            <div className="ymd-range-error" role="alert">
              {startError}
            </div>
          )}
        </div>
        <span className="ymd-range-tilde">~</span>
        <div className="ymd-range-cell">
          <DatePicker
            id={endId}
            aria-label={endLabel}
            format="YYYY-MM-DD"
            placeholder="종료일"
            value={endDay}
            onChange={handleEndChange}
            disabled={disabled}
            status={endInvalid ? 'error' : undefined}
            style={{ width: 140 }}
          />
          {endError && !reversed && (
            <div className="ymd-range-error" role="alert">
              {endError}
            </div>
          )}
        </div>
      </div>

      {reversed && (
        <div className="ymd-range-error" role="alert">
          {YMD_ORDER_ERROR_MSG}
        </div>
      )}
      {!reversed && error && (
        <div className="ymd-range-error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
