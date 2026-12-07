import dayjs from 'dayjs';
import { fmtDateTime, ymdToDate } from '../lib/format';
import { isEditorEmpty } from '../lib/html';
import { getLangInfo, LANGS } from '../lib/langs';
import {
  emptyL10n,
  type BannerSlideSection,
  type EventListSection,
  type PageSection,
  type PartnerListSection,
  type ThemeListSection,
} from './pageSchema';
import type {
  DbTables,
  LangCd,
  MockVjContent,
  NwdAdmin,
  NwdBoard,
  NwdBoardAttach,
  NwdBoardCategory,
  NwdBoardPost,
  NwdCode,
  NwdPage,
  NwdPageRevision,
  NwdRole,
  NwdTermsVersion,
  PostStatus,
  TermsStatus,
  VjDgtBadgePolicy,
  VjDgtBanner,
  VjDgtEvent,
  VjDgtPartner,
  VjDgtRgdId,
  VjDgtRgdIdStore,
  VjDgtThemeTravel,
  YMD,
} from './types';

export { emptyL10n };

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
): partner is VjDgtPartner & { CONTENTSID: string } {
  if (!partner) return false;
  return !partner.PARTNERNAME_KR?.trim() && Boolean(partner.CONTENTSID);
}

/**
 * 표시명이 연결 콘텐츠명일 때(PARTNERNAME_KR 비어 있고, 연결 콘텐츠의 TITLE_KR이 있을 때)
 * 회색 '(콘텐츠명)' 표시를 붙일지 여부. 표시 전용이며 검색·엑셀 문자열에는 쓰지 않는다.
 */
export function partnerShowsContentNameBadge(
  partner: VjDgtPartner | null | undefined,
  contentsById: ContentsLookup
): boolean {
  if (!partnerUsesContentName(partner)) return false;
  const content = lookupContent(contentsById, partner.CONTENTSID);
  return Boolean(content?.TITLE_KR?.trim());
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

// ───────── 약관 관리 (D-19, 6.17절, T16) ─────────

/** 브라우저 오늘 날짜('YYYYMMDD') */
export function todayYmd(): YMD {
  return dayjs().format('YYYYMMDD');
}

export const TERMS_STATUS_LABELS: Record<TermsStatus, string> = {
  draft: '작성 중',
  scheduled: '시행 예정',
  active: '시행 중',
  ended: '종료',
  deleted: '삭제됨',
};

/**
 * 약관 버전 상태 계산 (기획서 6.17절 '상태 판정' 표, 저장하지 않고 열 때마다 계산)
 * - USEYN 'n' → deleted
 * - CONFIRMYN 'n' → draft
 * - CONFIRMYN 'y' & today < EFFECT_DAY → scheduled
 * - CONFIRMYN 'y' & EFFECT_DAY <= today 중 EFFECT_DAY가 가장 늦은 1개 → active, 나머지 → ended
 */
export function termsStatus(
  v: NwdTermsVersion,
  sameType: readonly NwdTermsVersion[],
  today: YMD = todayYmd()
): TermsStatus {
  if (v.USEYN !== 'y') return 'deleted';
  if (v.CONFIRMYN !== 'y') return 'draft';
  if (today < v.EFFECT_DAY) return 'scheduled';

  let activeCandidate: NwdTermsVersion = v;
  for (const item of sameType) {
    if (item.USEYN !== 'y' || item.CONFIRMYN !== 'y' || item.EFFECT_DAY > today) {
      continue;
    }
    if (
      item.EFFECT_DAY > activeCandidate.EFFECT_DAY ||
      (item.EFFECT_DAY === activeCandidate.EFFECT_DAY &&
        item.VERSION_NO > activeCandidate.VERSION_NO)
    ) {
      activeCandidate = item;
    }
  }
  return activeCandidate.TMVID === v.TMVID ? 'active' : 'ended';
}

/**
 * 종료 버전의 종료일 계산 ('다음 확정 버전 시행일 - 1일', YMD).
 * 종료 버전이 아니면 null.
 */
export function termsEndDay(
  v: NwdTermsVersion,
  sameType: readonly NwdTermsVersion[],
  today: YMD = todayYmd()
): YMD | null {
  if (termsStatus(v, sameType, today) !== 'ended') {
    return null;
  }
  let nextConfirmed: NwdTermsVersion | null = null;
  for (const item of sameType) {
    if (item.USEYN !== 'y' || item.CONFIRMYN !== 'y') continue;
    if (item.EFFECT_DAY <= v.EFFECT_DAY) continue;
    if (!nextConfirmed || item.EFFECT_DAY < nextConfirmed.EFFECT_DAY) {
      nextConfirmed = item;
    }
  }
  if (!nextConfirmed) return null;
  const iso = ymdToDate(nextConfirmed.EFFECT_DAY);
  if (iso === '-') return null;
  return dayjs(iso).subtract(1, 'day').format('YYYYMMDD');
}

/** 같은 종류 사용여부 Y 중 VERSION_NO 최대(직전 버전) */
export function latestTermsVersion(
  sameType: readonly NwdTermsVersion[]
): NwdTermsVersion | null {
  let latest: NwdTermsVersion | null = null;
  for (const item of sameType) {
    if (item.USEYN !== 'y') continue;
    if (!latest || item.VERSION_NO > latest.VERSION_NO) {
      latest = item;
    }
  }
  return latest;
}

/** 같은 종류 사용여부 Y이고 상태가 작성 중·시행 예정인 버전(Q-TRM-03: 최대 1개) */
export function pendingTermsVersion(
  sameType: readonly NwdTermsVersion[],
  today: YMD = todayYmd()
): NwdTermsVersion | null {
  let pending: NwdTermsVersion | null = null;
  for (const item of sameType) {
    if (item.USEYN !== 'y') continue;
    const st = termsStatus(item, sameType, today);
    if (st !== 'draft' && st !== 'scheduled') continue;
    if (!pending || item.VERSION_NO > pending.VERSION_NO) {
      pending = item;
    }
  }
  return pending;
}

/**
 * [이전 버전과 비교] 대상 계산:
 * 같은 종류에서 이 버전보다 번호가 작은 사용여부 Y 버전 중 가장 큰 것.
 * 등록 모드(currentVersionNo === null)에서는 직전 버전(latestTermsVersion).
 */
export function prevTermsVersion(
  sameType: readonly NwdTermsVersion[],
  currentVersionNo: number | null
): NwdTermsVersion | null {
  if (currentVersionNo === null) {
    return latestTermsVersion(sameType);
  }
  let prev: NwdTermsVersion | null = null;
  for (const item of sameType) {
    if (item.USEYN !== 'y') continue;
    if (item.VERSION_NO >= currentVersionNo) continue;
    if (!prev || item.VERSION_NO > prev.VERSION_NO) {
      prev = item;
    }
  }
  return prev;
}

/** 본문이 비어 있지 않은 언어 탭 이름을 쉼표로 이어 반환 (예: 'KO, EN, JP') */
export function termsRegisteredLangs(
  v: Pick<NwdTermsVersion, 'CONTENT_KR' | 'CONTENT_EN' | 'CONTENT_JP' | 'CONTENT_CN' | 'CONTENT_ZH'>
): string {
  const registered: string[] = [];
  for (const lang of LANGS) {
    const html = v[`CONTENT_${lang.suffix}`];
    if (!isEditorEmpty(html)) {
      registered.push(lang.tab);
    }
  }
  return registered.length > 0 ? registered.join(', ') : '-';
}

/** termsType 코드가 현재 사용 가능(그룹 Y && 코드 Y)인지 확인 */
export function isTermsTypeActive(
  tables: Pick<DbTables, 'NWD_CODE_GROUP' | 'NWD_CODE'>,
  code: string
): boolean {
  const group = tables.NWD_CODE_GROUP.find((g) => g.GROUP_ID === 'termsType');
  if (!group || group.USEYN !== 'y') return false;
  const item = tables.NWD_CODE.find(
    (c) => c.GROUP_ID === 'termsType' && c.CODE === code
  );
  return Boolean(item && item.USEYN === 'y');
}

export type TermsTypeRow = {
  code: string;
  name: string;
  active: boolean;
  activeVersion: NwdTermsVersion | null;
  pendingVersion: NwdTermsVersion | null;
  pendingStatus: 'draft' | 'scheduled' | null;
  versions: NwdTermsVersion[];
};

/**
 * TRM-01 왼쪽 '약관 종류' 표의 행과 시행 중·다음 버전 요약 (기획서 6.17절)
 * - termsType 사용 코드(SORT_ORDER 순) + 사용 안 함이지만 버전이 있는 코드(그 뒤)
 * - 그룹 사용여부가 N이면 버전이 있는 코드만
 */
export function termsTypeRows(
  tables: Pick<DbTables, 'NWD_CODE_GROUP' | 'NWD_CODE' | 'NWD_TERMS_VERSION'>,
  today: YMD = todayYmd()
): TermsTypeRow[] {
  const group = tables.NWD_CODE_GROUP.find((g) => g.GROUP_ID === 'termsType');
  const groupActive = Boolean(group && group.USEYN === 'y');

  const versionsByType = new Map<string, NwdTermsVersion[]>();
  for (const v of tables.NWD_TERMS_VERSION) {
    const list = versionsByType.get(v.TERMS_TYPE);
    if (list) list.push(v);
    else versionsByType.set(v.TERMS_TYPE, [v]);
  }

  const allCodes = tables.NWD_CODE.filter((c) => c.GROUP_ID === 'termsType').sort(
    (a, b) => {
      if (a.SORT_ORDER !== b.SORT_ORDER) return a.SORT_ORDER - b.SORT_ORDER;
      return a.CODE.localeCompare(b.CODE);
    }
  );

  const activeList: Array<{ code: string; name: string; active: boolean }> = [];
  const inactiveList: Array<{ code: string; name: string; active: boolean }> = [];
  const seen = new Set<string>();

  for (const c of allCodes) {
    seen.add(c.CODE);
    const isCodeActive = groupActive && c.USEYN === 'y';
    if (isCodeActive) {
      activeList.push({ code: c.CODE, name: c.CODE_NAME, active: true });
    } else if ((versionsByType.get(c.CODE)?.length ?? 0) > 0) {
      inactiveList.push({ code: c.CODE, name: c.CODE_NAME, active: false });
    }
  }

  // 코드 테이블에 없지만 버전이 남아 있는 예외 종류도 뒤에 포함
  for (const typeCode of versionsByType.keys()) {
    if (!seen.has(typeCode)) {
      inactiveList.push({ code: typeCode, name: typeCode, active: false });
    }
  }

  return [...activeList, ...inactiveList].map(({ code, name, active }) => {
    const versions = versionsByType.get(code) ?? [];
    let activeVersion: NwdTermsVersion | null = null;
    for (const v of versions) {
      if (termsStatus(v, versions, today) === 'active') {
        activeVersion = v;
        break;
      }
    }
    const pending = pendingTermsVersion(versions, today);
    const pendingSt = pending ? termsStatus(pending, versions, today) : null;
    return {
      code,
      name,
      active,
      activeVersion,
      pendingVersion: pending,
      pendingStatus: pendingSt === 'draft' || pendingSt === 'scheduled' ? pendingSt : null,
      versions,
    };
  });
}

// ───────── 게시판 관리·게시판 (D-20, 6.18절, T17) ─────────

/** 게시판 ID → 메뉴 ID('brd_' + BOARD_ID) */
export function boardMenuId(boardId: string): `brd_${string}` {
  return `brd_${boardId}`;
}

/** 게시판 ID로 게시판 조회 */
export function boardById(
  tables: Pick<DbTables, 'NWD_BOARD'>,
  boardId: string | null | undefined
): NwdBoard | undefined {
  if (!boardId) return undefined;
  return tables.NWD_BOARD.find((b) => b.BOARD_ID === boardId);
}

/** 게시판별 분류 목록(SORT_ORDER 오름차순 → CATEGORY_ID 오름차순) */
export function boardCategories(
  tables: Pick<DbTables, 'NWD_BOARD_CATEGORY'>,
  boardId: string,
  options?: { activeOnly?: boolean }
): NwdBoardCategory[] {
  return tables.NWD_BOARD_CATEGORY.filter(
    (c) => c.BOARD_ID === boardId && (!options?.activeOnly || c.USEYN === 'y')
  ).sort((a, b) => {
    if (a.SORT_ORDER !== b.SORT_ORDER) return a.SORT_ORDER - b.SORT_ORDER;
    return a.CATEGORY_ID.localeCompare(b.CATEGORY_ID);
  });
}

/** 분류 ID로 국문 분류명 조회 (없으면 '-') */
export function boardCategoryName(
  tables: Pick<DbTables, 'NWD_BOARD_CATEGORY'>,
  categoryId: string | null | undefined
): string {
  if (!categoryId) return '-';
  const found = tables.NWD_BOARD_CATEGORY.find((c) => c.CATEGORY_ID === categoryId);
  return found ? found.CATEGORY_NAME_KR : '-';
}

/** 분류의 외국어 분류명 입력된 언어 탭 이름(쉼표 구분, 없으면 '-') */
export function boardCategoryLangs(
  cat: Pick<
    NwdBoardCategory,
    'CATEGORY_NAME_EN' | 'CATEGORY_NAME_JP' | 'CATEGORY_NAME_CN' | 'CATEGORY_NAME_ZH'
  >
): string {
  const tabs: string[] = [];
  for (const lang of LANGS) {
    if (lang.code === 'kr') continue;
    const key = `CATEGORY_NAME_${lang.suffix}` as
      | 'CATEGORY_NAME_EN'
      | 'CATEGORY_NAME_JP'
      | 'CATEGORY_NAME_CN'
      | 'CATEGORY_NAME_ZH';
    const val = cat[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      tabs.push(lang.tab);
    }
  }
  return tabs.length > 0 ? tabs.join(', ') : '-';
}

export const POST_STATUS_LABELS: Record<PostStatus, string> = {
  published: '게시 중',
  scheduled: '게시 예정',
  ended: '게시 종료',
  unpublished: '미게시',
};

/**
 * 게시글 게시 상태 계산 (기획서 6.18절, 열 때마다 분 단위 지금 기준 계산):
 * - USEYN 'n' → unpublished(미게시)
 * - ③ 게시 기간·예약 N → published(게시 중)
 * - ③ Y: now < POST_STDT → scheduled(게시 예정),
 *        POST_FNDT 있고 now > POST_FNDT → ended(게시 종료),
 *        그 밖 → published(게시 중)
 */
export function postStatus(
  post: Pick<NwdBoardPost, 'USEYN' | 'POST_STDT' | 'POST_FNDT'>,
  board: Pick<NwdBoard, 'USE_PERIOD_YN'>,
  now: Date | dayjs.Dayjs | string = new Date()
): PostStatus {
  if (post.USEYN !== 'y') return 'unpublished';
  if (board.USE_PERIOD_YN !== 'y') return 'published';

  const nowMinute = dayjs(now).format('YYYY-MM-DD HH:mm:00');
  if (post.POST_STDT) {
    const startMinute = dayjs(post.POST_STDT).isValid()
      ? dayjs(post.POST_STDT).format('YYYY-MM-DD HH:mm:00')
      : post.POST_STDT;
    if (nowMinute < startMinute) {
      return 'scheduled';
    }
  }
  if (post.POST_FNDT) {
    const endMinute = dayjs(post.POST_FNDT).isValid()
      ? dayjs(post.POST_FNDT).format('YYYY-MM-DD HH:mm:00')
      : post.POST_FNDT;
    if (nowMinute > endMinute) {
      return 'ended';
    }
  }
  return 'published';
}

/** 게시글 언어별 노출 문자열(노출 Y이고 제목이 있는 언어 탭 이름, 없으면 '-') */
export function postLangsShown(post: NwdBoardPost): string {
  return langExposure(post, 'TITLE');
}

/** 게시글의 사용 중(USEYN 'y') 첨부파일 목록(SORT_ORDER → ATTACHID 순) */
export function activePostAttaches(
  tables: Pick<DbTables, 'NWD_BOARD_ATTACH'>,
  postId: string
): NwdBoardAttach[] {
  return tables.NWD_BOARD_ATTACH.filter(
    (a) => a.POSTID === postId && a.USEYN === 'y'
  ).sort((a, b) => {
    if (a.SORT_ORDER !== b.SORT_ORDER) return a.SORT_ORDER - b.SORT_ORDER;
    return a.ATTACHID.localeCompare(b.ATTACHID);
  });
}

/** 게시 기간 표시 ('YYYY-MM-DD HH:mm ~ YYYY-MM-DD HH:mm', 종료 없으면 '… ~') */
export function formatPostPeriod(
  start: string | null | undefined,
  end: string | null | undefined
): string {
  if (!start && !end) return '-';
  const s = start ? fmtDateTime(start) : '';
  const e = end ? fmtDateTime(end) : '';
  if (s && e) return `${s} ~ ${e}`;
  if (s) return `${s} ~`;
  return `~ ${e}`;
}

// ───────── 페이지 관리 (D-21, 6.19절, T18·T20) ─────────

export type PagePublishState = 'unpublished' | 'published' | 'modified';

export const PAGE_PUBLISH_STATE_LABELS: Record<PagePublishState, string> = {
  unpublished: '미게시',
  published: '게시됨',
  modified: '게시됨 · 변경 있음',
};

/** 페이지의 현재 게시본(NWD_PAGE.PUBLISHED_REV와 일치하는 NWD_PAGE_REVISION) 조회 */
export function pageCurrentRevision(
  page: Pick<NwdPage, 'PAGEID' | 'PUBLISHED_REV'>,
  revisions: readonly NwdPageRevision[]
): NwdPageRevision | null {
  if (page.PUBLISHED_REV == null) return null;
  return (
    revisions.find(
      (r) => r.PAGEID === page.PAGEID && r.REV_NO === page.PUBLISHED_REV
    ) ?? null
  );
}

/**
 * 페이지 게시 상태 계산 (기획서 6.19절, T18):
 * - 게시본 없음 → 'unpublished' ('미게시')
 * - 있고 DRAFT_DATA === 현재 게시본 DATA (JSON 문자열 비교) → 'published' ('게시됨')
 * - 다르면 → 'modified' ('게시됨 · 변경 있음')
 */
export function pagePublishState(
  page: Pick<NwdPage, 'PAGEID' | 'PUBLISHED_REV' | 'DRAFT_DATA'>,
  revisions: readonly NwdPageRevision[]
): PagePublishState {
  const currentRev = pageCurrentRevision(page, revisions);
  if (!currentRev) return 'unpublished';
  return JSON.stringify(page.DRAFT_DATA) === JSON.stringify(currentRev.DATA)
    ? 'published'
    : 'modified';
}

/** 게시 언어 배열을 LANGS 순서 탭 이름 쉼표 문자열로 변환 (예: 'KO, EN'), 비면 '-' */
export function pageLangsDisplay(
  langs: readonly LangCd[] | null | undefined
): string {
  if (!langs || langs.length === 0) return '-';
  const set = new Set<LangCd>(langs);
  const tabs = LANGS.filter((l) => set.has(l.code)).map((l) => l.tab);
  return tabs.length > 0 ? tabs.join(', ') : '-';
}

export type PageBlockDataTables = Pick<
  DbTables,
  | 'VJ_DGT_BANNER'
  | 'VJ_DGT_PARTNERS'
  | 'VJ_DGT_EVENT'
  | 'VJ_DGT_THEME_TRAVEL'
  | 'VJ_DGT_RGD_ID_VERIFICATE'
>;

export type PageBlockDataItem =
  | VjDgtBanner
  | VjDgtPartner
  | VjDgtEvent
  | VjDgtThemeTravel;

function isWithinOptionalPeriod(
  stday: YMD | null | undefined,
  fnsday: YMD | null | undefined,
  today: YMD
): boolean {
  if (stday && today < stday) return false;
  if (fnsday && today > fnsday) return false;
  return true;
}

/**
 * 데이터 연결 블록이 가져오는 데이터 (기획서 6.19절 '데이터 연결 블록이 가져오는 데이터' 표, T18·T20)
 * - bannerSlide → VJ_DGT_BANNER
 * - partnerList → VJ_DGT_PARTNERS (인기: 최근 30일 인증 건수 내림차순 → CREATED 내림차순, 최신: CREATED 내림차순)
 * - eventList → VJ_DGT_EVENT (진행중 이벤트)
 * - themeList → VJ_DGT_THEME_TRAVEL
 * - 개수 제한(maxCount · count) 적용
 */
export function pageBlockData(
  tables: PageBlockDataTables,
  section: BannerSlideSection,
  lang: LangCd,
  now?: Date | dayjs.Dayjs | string
): VjDgtBanner[];
export function pageBlockData(
  tables: PageBlockDataTables,
  section: PartnerListSection,
  lang: LangCd,
  now?: Date | dayjs.Dayjs | string
): VjDgtPartner[];
export function pageBlockData(
  tables: PageBlockDataTables,
  section: EventListSection,
  lang: LangCd,
  now?: Date | dayjs.Dayjs | string
): VjDgtEvent[];
export function pageBlockData(
  tables: PageBlockDataTables,
  section: ThemeListSection,
  lang: LangCd,
  now?: Date | dayjs.Dayjs | string
): VjDgtThemeTravel[];
export function pageBlockData(
  tables: PageBlockDataTables,
  section: PageSection,
  lang: LangCd,
  now?: Date | dayjs.Dayjs | string
): PageBlockDataItem[];
export function pageBlockData(
  tables: PageBlockDataTables,
  section: PageSection,
  lang: LangCd,
  now: Date | dayjs.Dayjs | string = new Date()
): PageBlockDataItem[] {
  const nowDay = dayjs(now);
  const today: YMD = nowDay.format('YYYYMMDD');
  const suffix = getLangInfo(lang).suffix;

  if (section.type === 'bannerSlide') {
    const filtered = tables.VJ_DGT_BANNER.filter(
      (b) =>
        b.LANGCD === lang &&
        b.USEYN === 'y' &&
        isWithinOptionalPeriod(b.STDAY, b.FNSDAY, today)
    ).sort((a, b) => {
      if (a.SORT_ORDER !== b.SORT_ORDER) return a.SORT_ORDER - b.SORT_ORDER;
      return a.BANNERID.localeCompare(b.BANNERID);
    });
    if (section.maxCount != null) {
      return filtered.slice(0, Math.max(0, section.maxCount));
    }
    return filtered;
  }

  if (section.type === 'partnerList') {
    const useYnKey = `USEYN_${suffix}` as const;
    const catFilter = new Set(section.categories);
    const filtered = tables.VJ_DGT_PARTNERS.filter((p) => {
      if (p.USEYN !== 'y') return false;
      if (p[useYnKey] !== 'y') return false;
      if (!isWithinOptionalPeriod(p.STDAY, p.FNSDAY, today)) return false;
      if (catFilter.size > 0) {
        const cats = (p.CATEGORY ?? '')
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean);
        if (!cats.some((c) => catFilter.has(c))) return false;
      }
      return true;
    });

    if (section.sort === 'popular') {
      // 최근 30일(오늘 포함) QR 인증 수
      const sinceStr = nowDay
        .startOf('day')
        .subtract(29, 'day')
        .format('YYYY-MM-DD 00:00:00');
      const untilStr = nowDay.format('YYYY-MM-DD 23:59:59');
      const verifCount = new Map<string, number>();
      for (const v of tables.VJ_DGT_RGD_ID_VERIFICATE) {
        if (!v.PARTNERID) continue;
        // [D-42] 무효(USEYN 'N') 인증은 세지 않는다. 관리자 등록 정상분은 센다.
        if (v.USEYN === 'N') continue;
        if (v.CREATED < sinceStr || v.CREATED > untilStr) continue;
        verifCount.set(v.PARTNERID, (verifCount.get(v.PARTNERID) ?? 0) + 1);
      }
      filtered.sort((a, b) => {
        const ca = verifCount.get(a.PARTNERID) ?? 0;
        const cb = verifCount.get(b.PARTNERID) ?? 0;
        if (ca !== cb) return cb - ca;
        if (a.CREATED !== b.CREATED) return b.CREATED.localeCompare(a.CREATED);
        return b.PARTNERID.localeCompare(a.PARTNERID);
      });
    } else {
      filtered.sort((a, b) => {
        if (a.CREATED !== b.CREATED) return b.CREATED.localeCompare(a.CREATED);
        return b.PARTNERID.localeCompare(a.PARTNERID);
      });
    }

    return filtered.slice(0, Math.max(0, section.count));
  }

  if (section.type === 'eventList') {
    const useYnKey = `USEYN_${suffix}` as const;
    const filtered = tables.VJ_DGT_EVENT.filter(
      (e) =>
        e.USEYN === 'y' &&
        e[useYnKey] === 'y' &&
        today >= e.STDAY &&
        today <= e.FNSDAY
    ).sort((a, b) => {
      if (a.SORT_ORDER !== b.SORT_ORDER) return a.SORT_ORDER - b.SORT_ORDER;
      if (a.CREATED !== b.CREATED) return b.CREATED.localeCompare(a.CREATED);
      return b.EVENTID.localeCompare(a.EVENTID);
    });
    return filtered.slice(0, Math.max(0, section.count));
  }

  if (section.type === 'themeList') {
    const filtered = tables.VJ_DGT_THEME_TRAVEL.filter(
      (t) =>
        t.LANGCD === lang &&
        t.USEYN === 'y' &&
        isWithinOptionalPeriod(t.STDAY, t.FNSDAY, today)
    ).sort((a, b) => {
      if (a.SORT_ORDER !== b.SORT_ORDER) return a.SORT_ORDER - b.SORT_ORDER;
      return a.THEMEID.localeCompare(b.THEMEID);
    });
    return filtered.slice(0, Math.max(0, section.count));
  }

  return [];
}
