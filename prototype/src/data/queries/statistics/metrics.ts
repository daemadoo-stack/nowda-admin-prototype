import dayjs from 'dayjs';
import type {
  AmountMetrics,
  DateSpan,
  MonthItem,
  StatAgeGroup,
  StatFilter,
  StatGender,
  StatOwnerFilterValue,
  UseRow,
  UserMetrics,
} from './types';

export const OWNER_TYPE_ORDER: readonly StatOwnerFilterValue[] = [
  'public',
  'private',
  'event',
  'none',
];

export const OWNER_TYPE_LABELS: Record<StatOwnerFilterValue, string> = {
  public: '공영',
  private: '민영',
  event: '행사',
  none: '미지정',
};

export const GENDER_ORDER: readonly StatGender[] = ['여성', '남성', '탈퇴회원'];

export const AGE_GROUP_ORDER: readonly StatAgeGroup[] = [
  '19세 이하',
  '20대',
  '30대',
  '40대',
  '50대',
  '60대',
  '70대 이상',
  '탈퇴회원',
  '미상',
];

export const WEEKDAY_LABELS = [
  '월요일',
  '화요일',
  '수요일',
  '목요일',
  '금요일',
  '토요일',
  '일요일',
] as const;

export const HOUR_LABELS: readonly string[] = Array.from(
  { length: 24 },
  (_, h) => `${h}시`
);

/** 두 ISO 날짜('YYYY-MM-DD') 사이의 일 수 차이 (later - earlier, UTC 기준) */
export function daysBetween(earlierDate: string, laterDate: string): number {
  const a = Date.UTC(
    Number(earlierDate.slice(0, 4)),
    Number(earlierDate.slice(5, 7)) - 1,
    Number(earlierDate.slice(8, 10))
  );
  const b = Date.UTC(
    Number(laterDate.slice(0, 4)),
    Number(laterDate.slice(5, 7)) - 1,
    Number(laterDate.slice(8, 10))
  );
  return Math.round((b - a) / 86_400_000);
}

/** 'YYYY-MM'을 'YYYY년 M월' 표시로 변환 */
export function formatYearMonthLabel(ym: string): string {
  const year = ym.slice(0, 4);
  const monthNum = Number(ym.slice(5, 7));
  if (!year || !Number.isInteger(monthNum)) return ym;
  return `${year}년 ${monthNum}월`;
}

/**
 * S-03~S-06 회원 단위 지표 계산 (순수 함수)
 * - uses(S-03): 사용수
 * - uniqueUsers(S-04): 이용자수(중복 제거)
 * - repeatUsers(S-05): (회원, 날짜, 제휴처) 묶음 수 ≥ 2인 회원 수
 * - reusers(S-06): 기간 안 사용일 중 직전 사용일(lookbackRows 포함)과 30일 이상 떨어진 날이 1일 이상인 회원 수
 * - partnerCount: 사용 1건 이상인 제휴처 수
 *
 * 제휴처별 지표(C14·C23)는 rows와 lookbackRows를 그 제휴처 행만으로 잘라서 전달한다.
 */
export function userMetrics(
  rows: readonly UseRow[],
  lookbackRows: readonly UseRow[] = rows
): UserMetrics {
  const uses = rows.length;
  if (uses === 0) {
    return {
      uses: 0,
      uniqueUsers: 0,
      repeatUsers: 0,
      reusers: 0,
      partnerCount: 0,
    };
  }

  const partners = new Set<string>();
  const memberVisitKeys = new Map<string, Set<string>>();
  const memberPeriodDates = new Map<string, Set<string>>();

  for (const row of rows) {
    partners.add(row.partnerId);
    if (!row.memberId) continue;

    let visitKeys = memberVisitKeys.get(row.memberId);
    if (!visitKeys) {
      visitKeys = new Set<string>();
      memberVisitKeys.set(row.memberId, visitKeys);
    }
    visitKeys.add(`${row.date}|${row.partnerId}`);

    let dates = memberPeriodDates.get(row.memberId);
    if (!dates) {
      dates = new Set<string>();
      memberPeriodDates.set(row.memberId, dates);
    }
    dates.add(row.date);
  }

  const uniqueUsers = memberVisitKeys.size;
  let repeatUsers = 0;
  for (const visitKeys of memberVisitKeys.values()) {
    if (visitKeys.size >= 2) repeatUsers += 1;
  }

  // lookbackRows에서 기간 안 활동이 있는 회원들의 전체 사용 날짜 수집
  const memberAllDates = new Map<string, Set<string>>();
  for (const [memberId, periodDates] of memberPeriodDates) {
    memberAllDates.set(memberId, new Set(periodDates));
  }
  for (const row of lookbackRows) {
    if (!row.memberId) continue;
    const allDates = memberAllDates.get(row.memberId);
    if (allDates) {
      allDates.add(row.date);
    }
  }

  let reusers = 0;
  for (const [memberId, periodDates] of memberPeriodDates) {
    const allDatesSet = memberAllDates.get(memberId);
    if (!allDatesSet || allDatesSet.size < 2) continue;
    const sorted = Array.from(allDatesSet).sort();
    let isReuser = false;
    for (let i = 1; i < sorted.length; i++) {
      const currentDate = sorted[i];
      if (!periodDates.has(currentDate)) continue;
      if (daysBetween(sorted[i - 1], currentDate) >= 30) {
        isReuser = true;
        break;
      }
    }
    if (isReuser) reusers += 1;
  }

  return {
    uses,
    uniqueUsers,
    repeatUsers,
    reusers,
    partnerCount: partners.size,
  };
}

/** S-15 추정 금액 합계 및 단가 미입력 사용 건수 */
export function amountMetrics(rows: readonly UseRow[]): AmountMetrics {
  let benefit = 0;
  let spend = 0;
  let expected = 0;
  let missingPriceUses = 0;

  for (const row of rows) {
    benefit += row.benefitAmt;
    spend += row.spendAmt;
    expected += row.expectedAmt;
    if (row.priceMissing) missingPriceUses += 1;
  }

  return { benefit, spend, expected, missingPriceUses };
}

/** 단일 키로 행 개수 묶어 세기 */
export function countBy<T>(
  rows: readonly T[],
  keyFn: (row: T) => string
): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    const key = keyFn(row);
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}

/** 다중 키(예: 카테고리 2개 제휴처 S-13)로 행 개수 묶어 세기 */
export function countByMulti<T>(
  rows: readonly T[],
  keysFn: (row: T) => readonly string[]
): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    for (const key of keysFn(row)) {
      map.set(key, (map.get(key) ?? 0) + 1);
    }
  }
  return map;
}

/** 필터와 자료 범위(S-20)로 유효 시작~종료 날짜 계산 */
export function resolveEffectiveSpan(
  filter: Pick<StatFilter, 'from' | 'to'>,
  range: DateSpan | null
): DateSpan | null {
  const min = filter.from ?? range?.min ?? filter.to ?? null;
  const max = filter.to ?? range?.max ?? filter.from ?? null;
  if (!min || !max || min > max) return null;
  return { min, max };
}

/**
 * S-19 월 목록 계산 (과거 월 → 최근 월 오름차순)
 * - 기간 안에 하루라도 든 달 중 filter.years · filter.months를 만족하는 달
 * - 기간이 그 달 일부만 덮으면 partial = true ('(일부)' 표시용)
 * - 진행 중인 달의 monthEnd는 오늘(today)과 말일 중 이른 날
 */
export function monthList(
  filter: Pick<StatFilter, 'from' | 'to' | 'years' | 'months'>,
  range: DateSpan | null,
  today: string = dayjs().format('YYYY-MM-DD')
): MonthItem[] {
  const span = resolveEffectiveSpan(filter, range);
  if (!span) return [];

  const yearSet = new Set(filter.years);
  const monthSet = new Set(filter.months);
  const todayYm = today.slice(0, 7);

  const items: MonthItem[] = [];
  let cursor = dayjs(`${span.min.slice(0, 7)}-01`);
  const endCursor = dayjs(`${span.max.slice(0, 7)}-01`);

  while (!cursor.isAfter(endCursor, 'month')) {
    const ym = cursor.format('YYYY-MM');
    const year = ym.slice(0, 4);

    if (
      (yearSet.size === 0 || yearSet.has(year)) &&
      (monthSet.size === 0 || monthSet.has(ym))
    ) {
      const monthStart = `${ym}-01`;
      const lastDay = cursor.endOf('month').format('YYYY-MM-DD');
      const monthEnd = ym === todayYm && today < lastDay ? today : lastDay;

      const covStart = span.min > monthStart ? span.min : monthStart;
      const rawCovEnd = span.max < lastDay ? span.max : lastDay;
      const covEnd = ym === todayYm && rawCovEnd > monthEnd ? monthEnd : rawCovEnd;

      if (covStart <= covEnd) {
        const partial = covStart > monthStart || covEnd < lastDay;
        items.push({
          ym,
          label: formatYearMonthLabel(ym),
          start: covStart,
          end: covEnd,
          monthEnd,
          partial,
        });
      }
    }

    cursor = cursor.add(1, 'month');
  }

  return items;
}

/**
 * 기간 안 모든 날짜 목록('YYYY-MM-DD', 오름차순) — C04·C26 일자별 추이용
 * - filter.years · filter.months 조건도 함께 반영
 */
export function dayList(
  filter: Pick<StatFilter, 'from' | 'to' | 'years' | 'months'>,
  range: DateSpan | null
): string[] {
  const span = resolveEffectiveSpan(filter, range);
  if (!span) return [];

  const yearSet = new Set(filter.years);
  const monthSet = new Set(filter.months);

  const result: string[] = [];
  let cursor = dayjs(span.min);
  const end = dayjs(span.max);

  while (!cursor.isAfter(end, 'day')) {
    const iso = cursor.format('YYYY-MM-DD');
    const year = iso.slice(0, 4);
    const month = iso.slice(0, 7);
    if (
      (yearSet.size === 0 || yearSet.has(year)) &&
      (monthSet.size === 0 || monthSet.has(month))
    ) {
      result.push(iso);
    }
    cursor = cursor.add(1, 'day');
  }

  return result;
}

/**
 * C17 제휴처-일자별 사용수용: 기준 종료일로부터 거꾸로 count일('YYYY-MM-DD', 최근 날짜가 왼쪽)
 */
export function trailingDayList(endDate: string, count: number): string[] {
  if (!endDate || count <= 0) return [];
  const end = dayjs(endDate);
  if (!end.isValid()) return [];
  const result: string[] = [];
  for (let i = 0; i < count; i++) {
    result.push(end.subtract(i, 'day').format('YYYY-MM-DD'));
  }
  return result;
}
