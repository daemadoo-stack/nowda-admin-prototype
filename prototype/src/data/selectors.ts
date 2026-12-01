import dayjs from 'dayjs';
import { LANGS } from '../lib/langs';
import type {
  DbTables,
  MockVjContent,
  NwdAdmin,
  NwdCode,
  NwdRole,
  VjDgtBadgePolicy,
  VjDgtEvent,
  VjDgtPartner,
  VjDgtRgdId,
  VjDgtRgdIdStore,
} from './types';

export type ContentsLookup =
  | Map<string, MockVjContent>
  | Record<string, MockVjContent>
  | readonly MockVjContent[];

/** MOCK_VJ_CONTENTS 배열을 CONTENTSID 기준 Map으로 변환 */
export function buildContentsMap(
  contents: readonly MockVjContent[]
): Map<string, MockVjContent> {
  return new Map(contents.map((c) => [c.CONTENTSID, c]));
}

function lookupContent(
  contentsById: ContentsLookup,
  contentsId: string
): MockVjContent | undefined {
  if (contentsById instanceof Map) {
    return contentsById.get(contentsId);
  }
  if (Array.isArray(contentsById)) {
    return contentsById.find((c) => c.CONTENTSID === contentsId);
  }
  return (contentsById as Record<string, MockVjContent>)[contentsId];
}

/**
 * 제휴처 표시명 (기획서 4.7절):
 * PARTNERNAME_KR → 연결 콘텐츠 TITLE_KR → '(이름 없음)'
 */
export function partnerDisplayName(
  partner: VjDgtPartner | null | undefined,
  contentsById: ContentsLookup
): string {
  if (!partner) return '(이름 없음)';
  const direct = partner.PARTNERNAME_KR?.trim();
  if (direct) return direct;
  if (partner.CONTENTSID) {
    const content = lookupContent(contentsById, partner.CONTENTSID);
    const title = content?.TITLE_KR?.trim();
    if (title) return title;
  }
  return '(이름 없음)';
}

/** PARTNERNAME_KR이 비어 연결 콘텐츠명을 표시명으로 쓰는지 여부 */
export function partnerUsesContentName(
  partner: VjDgtPartner | null | undefined
): boolean {
  if (!partner) return false;
  return !partner.PARTNERNAME_KR?.trim() && Boolean(partner.CONTENTSID);
}

/**
 * 공통코드명 조회 (사용여부 N 코드도 이미 저장된 값 표시를 위해 그대로 조회).
 * 코드가 없으면 코드값 그대로 반환.
 */
export function codeName(
  tables: Pick<DbTables, 'NWD_CODE'>,
  groupId: string,
  code: string | null | undefined
): string {
  if (code == null || code === '') return '';
  const found = tables.NWD_CODE.find(
    (c) => c.GROUP_ID === groupId && c.CODE === code
  );
  return found ? found.CODE_NAME : code;
}

/**
 * 사용여부 Y인 공통코드 목록을 SORT_ORDER 오름차순(동률 시 CODE 오름차순)으로 반환.
 * 그룹이 없거나 그룹 사용여부가 N이면 빈 배열 반환(6.13절).
 */
export function activeCodes(
  tables: Pick<DbTables, 'NWD_CODE_GROUP' | 'NWD_CODE'>,
  groupId: string
): NwdCode[] {
  const group = tables.NWD_CODE_GROUP.find((g) => g.GROUP_ID === groupId);
  if (!group || group.USEYN !== 'y') return [];

  return tables.NWD_CODE
    .filter((c) => c.GROUP_ID === groupId && c.USEYN === 'y')
    .sort((a, b) => {
      if (a.SORT_ORDER !== b.SORT_ORDER) return a.SORT_ORDER - b.SORT_ORDER;
      return a.CODE.localeCompare(b.CODE);
    });
}

/** 쉼표 구분 스팟 분류 CSV를 코드명 배열로 변환 ('tour,food' → ['관광지', '식음료']) */
export function categoryNames(
  tables: Pick<DbTables, 'NWD_CODE'>,
  csv: string | null | undefined
): string[] {
  if (!csv) return [];
  return csv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((code) => codeName(tables, 'nowdaSpotCategory', code));
}

/** QR 대장에서 특정 제휴처에 연결된 행을 연결 순서(CHANGED 오름차순)로 반환 */
export function partnerQrList(
  tables: Pick<DbTables, 'VJ_DGT_RGD_ID_STORE'>,
  partnerId: string
): VjDgtRgdIdStore[] {
  return tables.VJ_DGT_RGD_ID_STORE
    .filter((s) => s.PARTNERID === partnerId)
    .sort((a, b) =>
      a.CHANGED < b.CHANGED ? -1 : a.CHANGED > b.CHANGED ? 1 : a.STORECODE.localeCompare(b.STORECODE)
    );
}

/** 회원 ID로 발급 회원 조회 */
export function memberById(
  tables: Pick<DbTables, 'VJ_DGT_RGD_ID'>,
  memberId: string | null | undefined
): VjDgtRgdId | undefined {
  if (!memberId) return undefined;
  return tables.VJ_DGT_RGD_ID.find((m) => m.ID === memberId);
}

/** 제휴처 ID로 제휴처 조회 */
export function partnerById(
  tables: Pick<DbTables, 'VJ_DGT_PARTNERS'>,
  partnerId: string | null | undefined
): VjDgtPartner | undefined {
  if (!partnerId) return undefined;
  return tables.VJ_DGT_PARTNERS.find((p) => p.PARTNERID === partnerId);
}

/** 배지 ID로 배지 정책 조회 */
export function badgeById(
  tables: Pick<DbTables, 'VJ_DGT_BADGE_POLICY'>,
  badgeId: string | null | undefined
): VjDgtBadgePolicy | undefined {
  if (!badgeId) return undefined;
  return tables.VJ_DGT_BADGE_POLICY.find((b) => b.BADGEID === badgeId);
}

/** 권한 ID로 권한 조회 */
export function roleById(
  tables: Pick<DbTables, 'NWD_ROLE'>,
  roleId: string | null | undefined
): NwdRole | undefined {
  if (!roleId) return undefined;
  return tables.NWD_ROLE.find((r) => r.ROLE_ID === roleId);
}

/** 관리자 ID로 관리자 조회 */
export function adminById(
  tables: Pick<DbTables, 'NWD_ADMIN'>,
  adminId: string | null | undefined
): NwdAdmin | undefined {
  if (!adminId) return undefined;
  return tables.NWD_ADMIN.find((a) => a.ADMIN_ID === adminId);
}

/** 관리자 ID로 관리자 이름 조회 (없으면 아이디 그대로, 빈 값이면 '-') */
export function adminName(
  tables: Pick<DbTables, 'NWD_ADMIN'>,
  adminId: string | null | undefined
): string {
  if (!adminId) return '-';
  const admin = adminById(tables, adminId);
  return admin ? admin.ADMIN_NAME : adminId;
}

/** 쿠폰 코드 수량·사용 현황 계산 (PTN-03·04·05 공용) */
export function couponCodeStats(
  tables: Pick<DbTables, 'VJ_DGT_COUPON_CODE'>,
  couponId: string
): {
  total: number;
  wait: number;
  issued: number;
  used: number;
  issuedMembers: number;
  totalUseCount: number;
  usedMembers: number;
} {
  const activeRows = tables.VJ_DGT_COUPON_CODE.filter(
    (c) => c.COUPONID === couponId && c.USEYN === 'y'
  );
  let wait = 0;
  let issued = 0;
  let used = 0;
  let issuedMembers = 0;
  let totalUseCount = 0;
  let usedMembers = 0;

  for (const row of activeRows) {
    if (row.CODE_STATUS === 'wait') wait += 1;
    else if (row.CODE_STATUS === 'issued') issued += 1;
    else if (row.CODE_STATUS === 'used') used += 1;

    if (row.VJ_DGT_RGD_ID) issuedMembers += 1;
    totalUseCount += row.USE_COUNT;
    if (row.USE_COUNT >= 1) usedMembers += 1;
  }

  return {
    total: activeRows.length,
    wait,
    issued,
    used,
    issuedMembers,
    totalUseCount,
    usedMembers,
  };
}

export type CouponQuantity = {
  total: number;
  wait: number;
  issued: number;
  used: number;
  members: number;
  useCount: number;
};

/**
 * 쿠폰 수량현황·요약 계산 (기획서 6.8절, T12):
 * - total: 사용여부 Y 코드 수, wait/issued/used: 상태별 건수
 * - members: 회원 ID가 있는 코드 수, useCount: USE_COUNT 합
 */
export function couponQuantity(
  tables: Pick<DbTables, 'VJ_DGT_COUPON_CODE'>,
  couponId: string
): CouponQuantity {
  const stats = couponCodeStats(tables, couponId);
  return {
    total: stats.total,
    wait: stats.wait,
    issued: stats.issued,
    used: stats.used,
    members: stats.issuedMembers,
    useCount: stats.totalUseCount,
  };
}

/**
 * 언어별 노출 요약 문자열 계산 (기획서 6.8절, Q-PTN-07):
 * USEYN_*가 'y'(또는 'Y')이고 `${prefix}_*`에 공백 외 글자가 있는 언어의 탭 이름을
 * LANGS 순서대로 ', '로 이어 반환한다. 해당 언어가 없으면 '-'.
 */
export function langExposure(row: object, prefix: string): string {
  const rec = row as Record<string, unknown>;
  const exposed: string[] = [];
  for (const lang of LANGS) {
    const useYn = rec[`USEYN_${lang.suffix}`];
    const name = rec[`${prefix}_${lang.suffix}`];
    const isY = typeof useYn === 'string' && useYn.toLowerCase() === 'y';
    const hasName = typeof name === 'string' && name.trim().length > 0;
    if (isY && hasName) {
      exposed.push(lang.tab);
    }
  }
  return exposed.length > 0 ? exposed.join(', ') : '-';
}

/** 기간(YYYYMMDD) 기준 진행상태 계산 (예정 / 진행중 / 종료) */
export function progressStatus(
  stday: string,
  fnsday: string,
  todayYmd: string = dayjs().format('YYYYMMDD')
): 'upcoming' | 'active' | 'ended' {
  if (todayYmd < stday) return 'upcoming';
  if (todayYmd > fnsday) return 'ended';
  return 'active';
}

export type EventStatus = 'scheduled' | 'ongoing' | 'ended';

/**
 * 이벤트 진행상태 계산 (기획서 6.3절, T08):
 * 오늘(YYYYMMDD) < STDAY → 'scheduled'(예정),
 * STDAY ≤ 오늘 ≤ FNSDAY → 'ongoing'(진행중),
 * 오늘 > FNSDAY → 'ended'(종료)
 */
export function eventStatus(
  event: Pick<VjDgtEvent, 'STDAY' | 'FNSDAY'>,
  today: string = dayjs().format('YYYYMMDD')
): EventStatus {
  const normalizedToday = today.replace(/\D/g, '');
  if (normalizedToday < event.STDAY) return 'scheduled';
  if (normalizedToday > event.FNSDAY) return 'ended';
  return 'ongoing';
}
