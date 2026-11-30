import dayjs from 'dayjs';

/** 현재 로컬 시각을 'YYYY-MM-DD HH:mm:ss' 문자열로 반환 */
export function nowStr(date?: Date | dayjs.Dayjs): string {
  return dayjs(date).format('YYYY-MM-DD HH:mm:ss');
}

/** 'YYYYMMDD'를 'YYYY-MM-DD'로 변환. 값이 없으면 '-' */
export function ymdToDate(ymd: string | null | undefined): string {
  if (!ymd) return '-';
  const cleaned = ymd.replace(/\D/g, '');
  if (cleaned.length !== 8) return '-';
  return `${cleaned.slice(0, 4)}-${cleaned.slice(4, 6)}-${cleaned.slice(6, 8)}`;
}

/** Date / Dayjs / 날짜 문자열을 'YYYYMMDD'로 변환 */
export function dateToYmd(value: Date | dayjs.Dayjs | string): string {
  return dayjs(value).format('YYYYMMDD');
}

/** 날짜·일시 문자열을 'YYYY-MM-DD' 형식으로 표시. 값이 없으면 '-' */
export function fmtDate(value: string | null | undefined): string {
  if (!value) return '-';
  if (/^\d{8}$/.test(value)) return ymdToDate(value);
  const d = dayjs(value);
  return d.isValid() ? d.format('YYYY-MM-DD') : '-';
}

/** 일시 문자열을 'YYYY-MM-DD HH:mm' 형식으로 표시. 값이 없으면 '-' */
export function fmtDateTime(value: string | null | undefined): string {
  if (!value) return '-';
  const d = dayjs(value);
  return d.isValid() ? d.format('YYYY-MM-DD HH:mm') : '-';
}

/** 시작일~종료일 기간 표시 ('YYYY-MM-DD ~ YYYY-MM-DD'). 둘 다 없으면 '-' */
export function fmtPeriod(
  start: string | null | undefined,
  end: string | null | undefined
): string {
  if (!start && !end) return '-';
  const s = fmtDate(start);
  const e = fmtDate(end);
  if (s === '-' && e === '-') return '-';
  return `${s} ~ ${e}`;
}

/** 숫자를 천 단위 쉼표 문자열로 표시 */
export function fmtNumber(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '-';
  return value.toLocaleString('ko-KR');
}
