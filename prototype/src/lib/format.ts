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

/** 포인트를 천 단위 쉼표 + 'P'로 표시 (값이 없으면 '-') */
export function fmtPoint(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '-';
  return `${fmtNumber(value)}P`;
}

/** 외국인 국가 코드 → 한글명 표 (CMN-P03, MEM-01) */
export const NATION_NAMES: Record<string, string> = {
  US: '미국',
  JP: '일본',
  CN: '중국',
  TW: '대만',
  HK: '홍콩',
  SG: '싱가포르',
  VN: '베트남',
  TH: '태국',
  FR: '프랑스',
  DE: '독일',
};

/** 국가 표시 ('미국(US)' 형식). 내국인이거나 값이 없으면 '-' */
export function fmtNation(
  nation: string | null | undefined,
  isForeign: boolean = true
): string {
  if (!isForeign || !nation) return '-';
  const code = nation.trim().toUpperCase();
  if (!code) return '-';
  const kr = NATION_NAMES[code];
  return kr ? `${kr}(${code})` : code;
}
