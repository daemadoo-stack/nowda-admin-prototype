import dayjs from 'dayjs';
import { maskPhone } from './masking';

export type DateRange = [string | null, string | null];

/** 다양한 날짜/일시 문자열을 'YYYY-MM-DD'로 정규화 */
function normalizeDateOnly(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d{8}$/.test(trimmed)) {
    return `${trimmed.slice(0, 4)}-${trimmed.slice(4, 6)}-${trimmed.slice(6, 8)}`;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const d = dayjs(trimmed);
  return d.isValid() ? d.format('YYYY-MM-DD') : null;
}

/**
 * 날짜/일시가 기간(range: [YYYY-MM-DD | null, YYYY-MM-DD | null]) 안에 포함되는지 비교.
 * 일시는 날짜 부분으로 비교한다(시작일 00:00 ~ 종료일 23:59, CR-07).
 */
export function inDateRange(
  value: string | null | undefined,
  range: DateRange
): boolean {
  const [start, end] = range;
  if (!start && !end) return true;
  const target = normalizeDateOnly(value);
  if (!target) return false;
  if (start && target < start) return false;
  if (end && target > end) return false;
  return true;
}

/**
 * 시작일~종료일(YYYYMMDD 또는 YYYY-MM-DD) 기간이 검색 기간(range)과 겹치는지 비교.
 */
export function overlapsRange(
  stYmd: string | null | undefined,
  fnYmd: string | null | undefined,
  range: DateRange
): boolean {
  const [rStart, rEnd] = range;
  if (!rStart && !rEnd) return true;

  const st = normalizeDateOnly(stYmd);
  const fn = normalizeDateOnly(fnYmd);

  if (st && rEnd && st > rEnd) return false;
  if (fn && rStart && fn < rStart) return false;
  return true;
}

/** 앞뒤 공백을 제거하고 대소문자를 무시한 포함 비교 (R-05) */
export function includesText(
  src: string | null | undefined,
  text: string | null | undefined
): boolean {
  const q = (text ?? '').trim().toLowerCase();
  if (!q) return true;
  if (src == null) return false;
  return src.toLowerCase().includes(q);
}

/** 앞뒤 공백을 제거한 일치 비교 (ID·코드 값, R-05) */
export function equalsId(
  src: string | null | undefined,
  text: string | null | undefined
): boolean {
  const q = (text ?? '').trim();
  if (!q) return true;
  if (src == null) return false;
  return src.trim() === q;
}

/** 문자열에서 숫자만 추출 */
export function digitsOnly(str: string | null | undefined): string {
  return (str ?? '').replace(/\D/g, '');
}

/** 기간 조건을 'YYYY-MM-DD~YYYY-MM-DD' 문자열로 변환 (둘 다 비면 null) */
export function formatDateRangeCondition(range: DateRange): string | null {
  const [start, end] = range;
  if (!start && !end) return null;
  return `${start ?? ''}~${end ?? ''}`;
}

/**
 * 개인정보 다운로드 이력(CONDITIONS)용 연락처 검색어 마스킹 (Q-SYS-14).
 * - 전체 번호(숫자 10자리 이상)이면 maskPhone 적용 ('010-****-5821')
 * - 번호 일부(예: '5821')이면 숫자만 그대로 반환
 */
export function maskPhoneQuery(text: string): string {
  const trimmed = text.trim();
  const digits = digitsOnly(trimmed);
  if (!digits) return '';
  if (digits.length >= 10) {
    return maskPhone(trimmed);
  }
  return digits;
}

/**
 * 개인정보 다운로드 이력 검색 조건 요약 생성 (Q-CMN-24).
 * 형식: '항목=값; 항목=값'. 빈 값·null·'전체'는 제외하고, 조건이 없으면 ''.
 */
export function buildConditions(
  pairs: Array<[string, string | null | undefined]>
): string {
  const parts: string[] = [];
  for (const [label, rawValue] of pairs) {
    if (rawValue == null) continue;
    const val = rawValue.trim();
    if (!val || val === '전체') continue;
    parts.push(`${label}=${val}`);
  }
  return parts.join('; ');
}
