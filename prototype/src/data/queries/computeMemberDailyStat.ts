import dayjs from 'dayjs';
import type { VjDgtRgdId } from '../types';

/** 날짜·일시 문자열('YYYYMMDD' 또는 'YYYY-MM-DD...')에서 'YYYY-MM-DD' 추출 */
export function toIsoDate(value: string): string {
  const trimmed = value.trim();
  if (/^\d{8}$/.test(trimmed)) {
    return `${trimmed.slice(0, 4)}-${trimmed.slice(4, 6)}-${trimmed.slice(6, 8)}`;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  return dayjs(trimmed).format('YYYY-MM-DD');
}

/**
 * 특정 대상일자(ymd: 'YYYYMMDD' 또는 'YYYY-MM-DD') 하루의 회원 집계 계산 (기획서 6.20절)
 * - JOIN_CNT: CREATED 날짜 = ymd 인 회원 수 (당일 가입·당일 탈퇴 포함)
 * - WITHDRAW_CNT: WITHDRAWN_AT 날짜 = ymd 인 회원 수
 * - TOTAL_CNT: CREATED 날짜 <= ymd 이고 (WITHDRAWN_AT 없음 또는 WITHDRAWN_AT 날짜 > ymd) 인 회원 수
 *
 * (순환 참조 db.ts ↔ seed/index.ts 방지를 위해 순수 계산 함수만 별도 모듈로 분리하고
 *  memberDailyStat.ts에서 그대로 다시 export한다.)
 */
export function computeMemberDailyStat(
  members: readonly VjDgtRgdId[],
  ymd: string
): { JOIN_CNT: number; WITHDRAW_CNT: number; TOTAL_CNT: number } {
  const targetDate = toIsoDate(ymd);
  let JOIN_CNT = 0;
  let WITHDRAW_CNT = 0;
  let TOTAL_CNT = 0;

  for (const member of members) {
    const createdDate = toIsoDate(member.CREATED);
    const withdrawnDate = member.WITHDRAWN_AT ? toIsoDate(member.WITHDRAWN_AT) : null;

    if (createdDate === targetDate) {
      JOIN_CNT += 1;
    }
    if (withdrawnDate === targetDate) {
      WITHDRAW_CNT += 1;
    }
    if (createdDate <= targetDate && (withdrawnDate === null || withdrawnDate > targetDate)) {
      TOTAL_CNT += 1;
    }
  }

  return { JOIN_CNT, WITHDRAW_CNT, TOTAL_CNT };
}
