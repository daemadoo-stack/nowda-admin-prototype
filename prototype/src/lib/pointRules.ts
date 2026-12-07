import type {
  GrantMethod,
  NwdPointGrant,
  PointType,
  VjDgtBadgePolicy,
  VjDgtPartner,
} from '../data/types';

/**
 * 포인트 부여내역(MEM-04) 상수·규칙 (기획서 6.21절 '값과 용어', T38)
 * 포인트 종류 이름은 공통코드 pointType의 코드명(codeName)을 쓴다.
 */
export const POINT_MIN = 1;
export const POINT_MAX = 100000;
export const TAMNA_POINT = 100;
export const HOMETOWN_POINT = 2000;
export const TAMNA_YEAR_LIMIT = 20;
export const PLEDGE_POINT = 100;

/** 부여 방식 이름 — TypeScript 상수(공통코드 아님) */
export const GRANT_METHOD_LABEL: Record<GrantMethod, string> = {
  auto: '자동',
  approval: '신청 승인',
  manual: '관리자 부여',
};

/** 부여 방식 선택지 순서(검색 조건) */
export const GRANT_METHOD_ORDER: GrantMethod[] = ['auto', 'approval', 'manual'];

/**
 * 관리자 부여 기본 포인트 (Q-PNT-03).
 * VISIT = 제휴처 REWARDPOINT, BADGE = 배지 REWARDPOINT, TAMNA = 100, HOMETOWN = 2,000.
 * 값이 0이거나 대상이 없으면 null(빈칸).
 */
export function defaultPoint(
  type: PointType,
  target: { partner?: VjDgtPartner | null; badge?: VjDgtBadgePolicy | null } = {}
): number | null {
  if (type === 'VISIT') {
    const v = target.partner?.REWARDPOINT ?? 0;
    return v > 0 ? v : null;
  }
  if (type === 'BADGE') {
    const v = target.badge?.REWARDPOINT ?? 0;
    return v > 0 ? v : null;
  }
  if (type === 'TAMNA') return TAMNA_POINT;
  if (type === 'PLEDGE') return PLEDGE_POINT;
  return HOMETOWN_POINT;
}

/** 그 회원의 올해(GRANT_AT 연도 = now 연도) 정상(USEYN 'y') 탐나는전 내역 건수 (Q-PNT-05) */
export function tamnaCountThisYear(
  grants: readonly NwdPointGrant[],
  memberId: string,
  now: Date | string = new Date()
): number {
  const year =
    typeof now === 'string' ? now.slice(0, 4) : String(now.getFullYear());
  let count = 0;
  for (const g of grants) {
    if (g.VJ_DGT_RGD_ID !== memberId) continue;
    if (g.POINT_TYPE !== 'TAMNA' || g.USEYN !== 'y') continue;
    if (g.GRANT_AT.slice(0, 4) === year) count += 1;
  }
  return count;
}

/** 그 회원의 정상(USEYN 'y') 가입 서약 내역 — 없으면 null (D-43, 회원당 1회) */
export function findActivePledgeGrant(
  grants: readonly NwdPointGrant[],
  memberId: string,
  excludeGrantId?: string
): NwdPointGrant | null {
  for (const g of grants) {
    if (g.VJ_DGT_RGD_ID !== memberId) continue;
    if (g.POINT_TYPE !== 'PLEDGE' || g.USEYN !== 'y') continue;
    if (excludeGrantId && g.GRANTID === excludeGrantId) continue;
    return g;
  }
  return null;
}

/** 포인트 값이 1~100,000 정수인지 */
export function isValidPoint(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= POINT_MIN &&
    value <= POINT_MAX
  );
}
