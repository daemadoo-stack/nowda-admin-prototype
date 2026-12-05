import dayjs from 'dayjs';
import { FIXED_MENU_IDS } from '../app/menuIds';
import { BLOCK_TYPES, SECTION_BACKGROUNDS, type PageData } from './pageSchema';
import { computeMemberDailyStat } from './queries/computeMemberDailyStat';
import { pkOf, TABLE_META, TABLE_ORDER } from './tableMeta';
import { ERASED, WITHDRAWN_NAME, type Audit, type DbTables } from './types';

const VALID_BLOCK_TYPE_SET = new Set<string>(BLOCK_TYPES);
const VALID_BACKGROUND_SET = new Set<string>(SECTION_BACKGROUNDS);
const VALID_LANG_SET = new Set<string>(['kr', 'en', 'jp', 'cn', 'zh']);

function collectPageImagePaths(data: PageData | null | undefined): string[] {
  if (!data || !Array.isArray(data.sections)) return [];
  const paths: string[] = [];
  for (const sec of data.sections) {
    if (!sec || typeof sec !== 'object') continue;
    if (sec.type === 'intro' && sec.backgroundImage) {
      paths.push(sec.backgroundImage);
    } else if (sec.type === 'imageText' && sec.image) {
      paths.push(sec.image);
    } else if (sec.type === 'levelCards' && Array.isArray(sec.cards)) {
      for (const card of sec.cards) {
        if (card?.image) paths.push(card.image);
      }
    } else if (sec.type === 'stepCards' && Array.isArray(sec.cards)) {
      for (const card of sec.cards) {
        if (card?.image) paths.push(card.image);
      }
    } else if (sec.type === 'iconGrid' && Array.isArray(sec.items)) {
      for (const item of sec.items) {
        if (item?.icon) paths.push(item.icon);
      }
    } else if (sec.type === 'cardGroup' && Array.isArray(sec.cards)) {
      for (const card of sec.cards) {
        if (card?.image) paths.push(card.image);
      }
    }
  }
  return paths;
}

function isValidPageDataStructure(data: PageData | null | undefined): boolean {
  if (!data || typeof data !== 'object') return false;
  if (data.schemaVersion !== 1) return false;
  if (!Array.isArray(data.langs) || data.langs.length === 0 || data.langs[0] !== 'kr') {
    return false;
  }
  const seenLangs = new Set<string>();
  for (const l of data.langs) {
    if (typeof l !== 'string' || !VALID_LANG_SET.has(l) || seenLangs.has(l)) {
      return false;
    }
    seenLangs.add(l);
  }
  if (!Array.isArray(data.sections)) return false;

  const seenSecIds = new Set<string>();
  const seenItemIds = new Set<string>();

  const checkItems = (
    arr: unknown,
    min: number,
    max: number
  ): boolean => {
    if (!Array.isArray(arr) || arr.length < min || arr.length > max) {
      return false;
    }
    for (const it of arr) {
      const id = (it as { id?: unknown } | null)?.id;
      if (typeof id !== 'string' || !id.trim() || seenItemIds.has(id)) {
        return false;
      }
      seenItemIds.add(id);
    }
    return true;
  };

  for (const sec of data.sections) {
    if (!sec || typeof sec !== 'object') return false;
    if (typeof sec.id !== 'string' || !sec.id.trim() || seenSecIds.has(sec.id)) {
      return false;
    }
    seenSecIds.add(sec.id);
    if (typeof sec.type !== 'string' || !VALID_BLOCK_TYPE_SET.has(sec.type)) {
      return false;
    }
    if (
      typeof sec.background !== 'string' ||
      !VALID_BACKGROUND_SET.has(sec.background) ||
      (sec.type === 'bannerSlide' && sec.background !== 'white')
    ) {
      return false;
    }
    if (
      sec.type === 'intro' &&
      sec.backgroundTextTone !== 'light' &&
      sec.backgroundTextTone !== 'dark'
    ) {
      return false;
    }
    if (sec.type === 'levelCards') {
      if (!checkItems(sec.cards, 1, 6)) return false;
    } else if (sec.type === 'stepCards') {
      if (!checkItems(sec.cards, 1, 6)) return false;
    } else if (sec.type === 'iconGrid') {
      if (!checkItems(sec.items, 1, 24)) return false;
    } else if (sec.type === 'quickLinks') {
      if (!checkItems(sec.items, 2, 6)) return false;
    } else if (sec.type === 'cardGroup') {
      if (!checkItems(sec.cards, 1, 6)) return false;
    } else if (sec.type === 'table') {
      if (
        !Array.isArray(sec.headers) ||
        sec.headers.length < 2 ||
        sec.headers.length > 4
      ) {
        return false;
      }
      if (!checkItems(sec.rows, 1, 20)) return false;
      for (const row of sec.rows) {
        if (!Array.isArray(row.cells) || row.cells.length !== sec.headers.length) {
          return false;
        }
      }
    }
  }
  return true;
}

export type IntegrityCheckResult = {
  id: string;
  desc: string;
  count: number;
  samples: string[];
};

const MAX_SAMPLES = 3;

function makeCollector(id: string, desc: string) {
  let count = 0;
  const samples: string[] = [];
  return {
    add(pk: string) {
      count += 1;
      if (samples.length < MAX_SAMPLES) {
        samples.push(pk);
      }
    },
    result(): IntegrityCheckResult {
      return { id, desc, count, samples };
    },
  };
}

/**
 * 기획서 7.2절 정합성 점검 규칙 실행:
 * F-01~F-31, L-01~L-02, U-01~U-11, IR-01~IR-12
 */
export function runIntegrityChecks(
  tables: DbTables,
  menuIdList: readonly string[] = FIXED_MENU_IDS
): IntegrityCheckResult[] {
  const memberIds = new Set(tables.VJ_DGT_RGD_ID.map((r) => r.ID));
  const partnerIds = new Set(tables.VJ_DGT_PARTNERS.map((r) => r.PARTNERID));
  const storeCodes = new Set(tables.VJ_DGT_RGD_ID_STORE.map((r) => r.STORECODE));
  const verifIds = new Set(tables.VJ_DGT_RGD_ID_VERIFICATE.map((r) => r.ID));
  const couponIds = new Set(tables.VJ_DGT_COUPON.map((r) => r.COUPONID));
  const badgeIds = new Set(tables.VJ_DGT_BADGE_POLICY.map((r) => r.BADGEID));
  const contentIds = new Set(tables.MOCK_VJ_CONTENTS.map((r) => r.CONTENTSID));
  const adminIds = new Set(tables.NWD_ADMIN.map((r) => r.ADMIN_ID));
  const roleIds = new Set(tables.NWD_ROLE.map((r) => r.ROLE_ID));
  const boardIds = new Set(tables.NWD_BOARD.map((r) => r.BOARD_ID));
  const boardCategoryById = new Map(
    tables.NWD_BOARD_CATEGORY.map((r) => [r.CATEGORY_ID, r])
  );
  const boardPostIds = new Set(tables.NWD_BOARD_POST.map((r) => r.POSTID));
  const pageIds = new Set(tables.NWD_PAGE.map((r) => r.PAGEID));
  const fileIds = new Set(tables.NWD_FILE.map((r) => r.FILEID));
  // F-19 [D-20]: 고정 메뉴 ID이거나 'brd_' + NWD_BOARD.BOARD_ID(사용여부 무관)
  const menuIds = new Set<string>([
    ...menuIdList,
    ...tables.NWD_BOARD.map((b) => `brd_${b.BOARD_ID}`),
  ]);
  const termsIds = new Set(tables.NWD_TERMS_VERSION.map((r) => r.TMVID));

  const codeSet = (groupId: string): Set<string> =>
    new Set(tables.NWD_CODE.filter((c) => c.GROUP_ID === groupId).map((c) => c.CODE));

  const spotCatCodes = codeSet('nowdaSpotCategory');
  const langCodes = codeSet('langcd');
  const aprvReqTypeCodes = codeSet('aprvReqType');
  const aprvReqFromTypeCodes = codeSet('aprvReqFromType');
  const termsTypeCodes = codeSet('termsType');

  const results: IntegrityCheckResult[] = [];

  // F-01: VJ_DGT_RGD_ID_VERIFICATE.VJ_DGT_RGD_ID → VJ_DGT_RGD_ID.ID (NULL 허용)
  {
    const c = makeCollector('F-01', '인증 이력의 회원 ID → 발급 회원');
    for (const row of tables.VJ_DGT_RGD_ID_VERIFICATE) {
      if (row.VJ_DGT_RGD_ID != null && !memberIds.has(row.VJ_DGT_RGD_ID)) {
        c.add(pkOf('VJ_DGT_RGD_ID_VERIFICATE', row));
      }
    }
    results.push(c.result());
  }

  // F-02: VJ_DGT_RGD_ID_VERIFICATE.PARTNERID → VJ_DGT_PARTNERS.PARTNERID (NULL 허용)
  {
    const c = makeCollector('F-02', '인증 이력의 제휴처 ID → 제휴처');
    for (const row of tables.VJ_DGT_RGD_ID_VERIFICATE) {
      if (row.PARTNERID != null && !partnerIds.has(row.PARTNERID)) {
        c.add(pkOf('VJ_DGT_RGD_ID_VERIFICATE', row));
      }
    }
    results.push(c.result());
  }

  // F-03: VJ_DGT_RGD_ID_VERIFICATE.STORECODE → VJ_DGT_RGD_ID_STORE.STORECODE (NOT NULL)
  {
    const c = makeCollector('F-03', '인증 이력의 가맹점코드 → QR 대장');
    for (const row of tables.VJ_DGT_RGD_ID_VERIFICATE) {
      if (!row.STORECODE || !storeCodes.has(row.STORECODE)) {
        c.add(pkOf('VJ_DGT_RGD_ID_VERIFICATE', row));
      }
    }
    results.push(c.result());
  }

  // F-04: VJ_DGT_RGD_ID_APRV_REQ.VJ_DGT_RGD_ID → VJ_DGT_RGD_ID.ID (NOT NULL)
  {
    const c = makeCollector('F-04', '승인적립 요청의 회원 ID → 발급 회원');
    for (const row of tables.VJ_DGT_RGD_ID_APRV_REQ) {
      if (!row.VJ_DGT_RGD_ID || !memberIds.has(row.VJ_DGT_RGD_ID)) {
        c.add(pkOf('VJ_DGT_RGD_ID_APRV_REQ', row));
      }
    }
    results.push(c.result());
  }

  // F-05: VJ_DGT_RGD_ID_APRV_REQ.VERIFICATE_ID → VJ_DGT_RGD_ID_VERIFICATE.ID (NULL 허용)
  {
    const c = makeCollector('F-05', '승인적립 요청의 인증 ID → 인증 이력');
    for (const row of tables.VJ_DGT_RGD_ID_APRV_REQ) {
      if (row.VERIFICATE_ID != null && !verifIds.has(row.VERIFICATE_ID)) {
        c.add(pkOf('VJ_DGT_RGD_ID_APRV_REQ', row));
      }
    }
    results.push(c.result());
  }

  // F-06: VJ_DGT_RGD_ID_APRV_REQ.APRV_ACTOR_ID → NWD_ADMIN.ADMIN_ID (NULL 허용)
  {
    const c = makeCollector('F-06', '승인적립 요청의 처리자 ID → 관리자');
    for (const row of tables.VJ_DGT_RGD_ID_APRV_REQ) {
      if (row.APRV_ACTOR_ID != null && !adminIds.has(row.APRV_ACTOR_ID)) {
        c.add(pkOf('VJ_DGT_RGD_ID_APRV_REQ', row));
      }
    }
    results.push(c.result());
  }

  // F-07: VJ_DGT_COUPON.PARTNERID → VJ_DGT_PARTNERS.PARTNERID (NOT NULL)
  {
    const c = makeCollector('F-07', '쿠폰의 제휴처 ID → 제휴처');
    for (const row of tables.VJ_DGT_COUPON) {
      if (!row.PARTNERID || !partnerIds.has(row.PARTNERID)) {
        c.add(pkOf('VJ_DGT_COUPON', row));
      }
    }
    results.push(c.result());
  }

  // F-08: VJ_DGT_COUPON_CODE.COUPONID → VJ_DGT_COUPON.COUPONID (NOT NULL)
  {
    const c = makeCollector('F-08', '쿠폰 코드의 쿠폰 ID → 쿠폰');
    for (const row of tables.VJ_DGT_COUPON_CODE) {
      if (!row.COUPONID || !couponIds.has(row.COUPONID)) {
        c.add(pkOf('VJ_DGT_COUPON_CODE', row));
      }
    }
    results.push(c.result());
  }

  // F-09: VJ_DGT_COUPON_CODE.VJ_DGT_RGD_ID → VJ_DGT_RGD_ID.ID (NULL 허용)
  {
    const c = makeCollector('F-09', '쿠폰 코드의 회원 ID → 발급 회원');
    for (const row of tables.VJ_DGT_COUPON_CODE) {
      if (row.VJ_DGT_RGD_ID != null && !memberIds.has(row.VJ_DGT_RGD_ID)) {
        c.add(pkOf('VJ_DGT_COUPON_CODE', row));
      }
    }
    results.push(c.result());
  }

  // F-10: VJ_DGT_BADGE_POLICY.TARGET_PARTNERIDS(각 값) → VJ_DGT_PARTNERS.PARTNERID
  {
    const c = makeCollector('F-10', '배지 정책의 지정 제휴처 ID → 제휴처');
    for (const row of tables.VJ_DGT_BADGE_POLICY) {
      const invalid = row.TARGET_PARTNERIDS.some((pid) => !partnerIds.has(pid));
      if (invalid) {
        c.add(pkOf('VJ_DGT_BADGE_POLICY', row));
      }
    }
    results.push(c.result());
  }

  // F-11: VJ_DGT_BADGE_ACQUIRE.BADGEID → VJ_DGT_BADGE_POLICY.BADGEID (NOT NULL)
  {
    const c = makeCollector('F-11', '배지 획득의 배지 ID → 배지 정책');
    for (const row of tables.VJ_DGT_BADGE_ACQUIRE) {
      if (!row.BADGEID || !badgeIds.has(row.BADGEID)) {
        c.add(pkOf('VJ_DGT_BADGE_ACQUIRE', row));
      }
    }
    results.push(c.result());
  }

  // F-12: VJ_DGT_BADGE_ACQUIRE.VJ_DGT_RGD_ID → VJ_DGT_RGD_ID.ID (NOT NULL)
  {
    const c = makeCollector('F-12', '배지 획득의 회원 ID → 발급 회원');
    for (const row of tables.VJ_DGT_BADGE_ACQUIRE) {
      if (!row.VJ_DGT_RGD_ID || !memberIds.has(row.VJ_DGT_RGD_ID)) {
        c.add(pkOf('VJ_DGT_BADGE_ACQUIRE', row));
      }
    }
    results.push(c.result());
  }

  // F-13: VJ_DGT_PARTNERS.CATEGORY(쉼표 구분 각 값) → NWD_CODE(nowdaSpotCategory) (NULL 허용)
  {
    const c = makeCollector('F-13', '제휴처의 스팟 분류 → 공통코드(nowdaSpotCategory)');
    for (const row of tables.VJ_DGT_PARTNERS) {
      if (row.CATEGORY != null && row.CATEGORY.trim() !== '') {
        const tokens = row.CATEGORY.split(',').map((s) => s.trim());
        const invalid = tokens.some((tok) => !tok || !spotCatCodes.has(tok));
        if (invalid) {
          c.add(pkOf('VJ_DGT_PARTNERS', row));
        }
      }
    }
    results.push(c.result());
  }

  // F-14: VJ_DGT_BANNER.LANGCD, VJ_DGT_THEME_TRAVEL.LANGCD → NWD_CODE(langcd) (NOT NULL)
  {
    const c = makeCollector('F-14', '배너·테마여행의 언어 코드 → 공통코드(langcd)');
    for (const row of tables.VJ_DGT_BANNER) {
      if (!row.LANGCD || !langCodes.has(row.LANGCD)) {
        c.add(pkOf('VJ_DGT_BANNER', row));
      }
    }
    for (const row of tables.VJ_DGT_THEME_TRAVEL) {
      if (!row.LANGCD || !langCodes.has(row.LANGCD)) {
        c.add(pkOf('VJ_DGT_THEME_TRAVEL', row));
      }
    }
    results.push(c.result());
  }

  // F-15: VJ_DGT_RGD_ID_APRV_REQ.APRV_REQ_TYPE / APRV_REQ_FROM_TYPE → NWD_CODE
  {
    const c = makeCollector('F-15', '승인적립 요청의 타입·신청구분 → 공통코드');
    for (const row of tables.VJ_DGT_RGD_ID_APRV_REQ) {
      const badType = !row.APRV_REQ_TYPE || !aprvReqTypeCodes.has(row.APRV_REQ_TYPE);
      const badFrom =
        row.APRV_REQ_FROM_TYPE != null && !aprvReqFromTypeCodes.has(row.APRV_REQ_FROM_TYPE);
      if (badType || badFrom) {
        c.add(pkOf('VJ_DGT_RGD_ID_APRV_REQ', row));
      }
    }
    results.push(c.result());
  }

  // F-16: VJ_DGT_PARTNERS.CONTENTSID, VJ_DGT_THEME_TRAVEL.CONTENTSID → MOCK_VJ_CONTENTS (NULL 허용)
  {
    const c = makeCollector('F-16', '제휴처·테마여행의 콘텐츠 ID → 비짓제주 콘텐츠');
    for (const row of tables.VJ_DGT_PARTNERS) {
      if (row.CONTENTSID != null && !contentIds.has(row.CONTENTSID)) {
        c.add(pkOf('VJ_DGT_PARTNERS', row));
      }
    }
    for (const row of tables.VJ_DGT_THEME_TRAVEL) {
      if (row.CONTENTSID != null && !contentIds.has(row.CONTENTSID)) {
        c.add(pkOf('VJ_DGT_THEME_TRAVEL', row));
      }
    }
    results.push(c.result());
  }

  // F-17: NWD_ADMIN.ROLE_ID → NWD_ROLE.ROLE_ID (NOT NULL)
  {
    const c = makeCollector('F-17', '관리자의 권한 ID → 권한');
    for (const row of tables.NWD_ADMIN) {
      if (!row.ROLE_ID || !roleIds.has(row.ROLE_ID)) {
        c.add(pkOf('NWD_ADMIN', row));
      }
    }
    results.push(c.result());
  }

  // F-18: NWD_ROLE_MENU.ROLE_ID → NWD_ROLE.ROLE_ID (NOT NULL)
  {
    const c = makeCollector('F-18', '화면 권한의 권한 ID → 권한');
    for (const row of tables.NWD_ROLE_MENU) {
      if (!row.ROLE_ID || !roleIds.has(row.ROLE_ID)) {
        c.add(pkOf('NWD_ROLE_MENU', row));
      }
    }
    results.push(c.result());
  }

  // F-19: NWD_ROLE_MENU.MENU_ID → 메뉴 레지스트리 (NOT NULL)
  {
    const c = makeCollector('F-19', '화면 권한의 메뉴 ID → 메뉴 레지스트리');
    for (const row of tables.NWD_ROLE_MENU) {
      if (!row.MENU_ID || !menuIds.has(row.MENU_ID)) {
        c.add(pkOf('NWD_ROLE_MENU', row));
      }
    }
    results.push(c.result());
  }

  // F-20: NWD_PRIVACY_LOG.ADMIN_ID → NWD_ADMIN.ADMIN_ID (NOT NULL)
  {
    const c = makeCollector('F-20', '개인정보 다운로드 이력의 관리자 ID → 관리자');
    for (const row of tables.NWD_PRIVACY_LOG) {
      if (!row.ADMIN_ID || !adminIds.has(row.ADMIN_ID)) {
        c.add(pkOf('NWD_PRIVACY_LOG', row));
      }
    }
    results.push(c.result());
  }

  // F-21: 감사 컬럼 OWNER·MODIFIER → NWD_ADMIN.ADMIN_ID (NOT NULL)
  {
    const c = makeCollector('F-21', '감사 컬럼(OWNER·MODIFIER) → 관리자');
    for (const tableName of TABLE_ORDER) {
      if (TABLE_META[tableName].audit !== 'full') continue;
      const rows = tables[tableName] as unknown as Audit[];
      for (const row of rows) {
        if (!row.OWNER || !adminIds.has(row.OWNER) || !row.MODIFIER || !adminIds.has(row.MODIFIER)) {
          c.add(pkOf(tableName, row as never));
        }
      }
    }
    results.push(c.result());
  }

  // F-22: NWD_ADMIN_AUTH_CODE.ADMIN_ID → NWD_ADMIN.ADMIN_ID (NOT NULL)
  {
    const c = makeCollector('F-22', '인증번호의 관리자 ID → 관리자');
    for (const row of tables.NWD_ADMIN_AUTH_CODE) {
      if (!row.ADMIN_ID || !adminIds.has(row.ADMIN_ID)) {
        c.add(pkOf('NWD_ADMIN_AUTH_CODE', row));
      }
    }
    results.push(c.result());
  }

  // F-23: NWD_TERMS_VERSION.TERMS_TYPE → NWD_CODE(termsType) (NOT NULL)
  {
    const c = makeCollector('F-23', '약관 버전의 약관 종류 → 공통코드(termsType)');
    for (const row of tables.NWD_TERMS_VERSION) {
      if (!row.TERMS_TYPE || !termsTypeCodes.has(row.TERMS_TYPE)) {
        c.add(pkOf('NWD_TERMS_VERSION', row));
      }
    }
    results.push(c.result());
  }

  // F-24: NWD_TERMS_VERSION.CONFIRMED_BY → NWD_ADMIN.ADMIN_ID (NULL 허용)
  {
    const c = makeCollector('F-24', '약관 버전의 확정자 ID → 관리자');
    for (const row of tables.NWD_TERMS_VERSION) {
      if (row.CONFIRMED_BY != null && !adminIds.has(row.CONFIRMED_BY)) {
        c.add(pkOf('NWD_TERMS_VERSION', row));
      }
    }
    results.push(c.result());
  }

  // F-25: NWD_TERMS_VERSION.BASE_TMVID → NWD_TERMS_VERSION.TMVID (NULL 허용)
  {
    const c = makeCollector('F-25', '약관 버전의 복사 원본 ID → 약관 버전');
    for (const row of tables.NWD_TERMS_VERSION) {
      if (row.BASE_TMVID != null && !termsIds.has(row.BASE_TMVID)) {
        c.add(pkOf('NWD_TERMS_VERSION', row));
      }
    }
    results.push(c.result());
  }

  // F-26: NWD_BOARD_CATEGORY.BOARD_ID → NWD_BOARD.BOARD_ID (NOT NULL)
  {
    const c = makeCollector('F-26', '게시판 분류의 게시판 ID → 게시판');
    for (const row of tables.NWD_BOARD_CATEGORY) {
      if (!row.BOARD_ID || !boardIds.has(row.BOARD_ID)) {
        c.add(pkOf('NWD_BOARD_CATEGORY', row));
      }
    }
    results.push(c.result());
  }

  // F-27: NWD_BOARD_POST.BOARD_ID → NWD_BOARD.BOARD_ID (NOT NULL)
  {
    const c = makeCollector('F-27', '게시글의 게시판 ID → 게시판');
    for (const row of tables.NWD_BOARD_POST) {
      if (!row.BOARD_ID || !boardIds.has(row.BOARD_ID)) {
        c.add(pkOf('NWD_BOARD_POST', row));
      }
    }
    results.push(c.result());
  }

  // F-28: NWD_BOARD_POST.CATEGORY_ID → NWD_BOARD_CATEGORY.CATEGORY_ID (NULL 허용)
  {
    const c = makeCollector('F-28', '게시글의 분류 ID → 게시판 분류');
    for (const row of tables.NWD_BOARD_POST) {
      if (row.CATEGORY_ID != null && !boardCategoryById.has(row.CATEGORY_ID)) {
        c.add(pkOf('NWD_BOARD_POST', row));
      }
    }
    results.push(c.result());
  }

  // F-29: NWD_BOARD_ATTACH.POSTID → NWD_BOARD_POST.POSTID (NOT NULL)
  {
    const c = makeCollector('F-29', '게시글 첨부의 게시글 ID → 게시글');
    for (const row of tables.NWD_BOARD_ATTACH) {
      if (!row.POSTID || !boardPostIds.has(row.POSTID)) {
        c.add(pkOf('NWD_BOARD_ATTACH', row));
      }
    }
    results.push(c.result());
  }

  // F-30: NWD_PAGE_REVISION.PAGEID → NWD_PAGE.PAGEID (NOT NULL)
  {
    const c = makeCollector('F-30', '페이지 게시 이력의 페이지 ID → 페이지');
    for (const row of tables.NWD_PAGE_REVISION) {
      if (!row.PAGEID || !pageIds.has(row.PAGEID)) {
        c.add(pkOf('NWD_PAGE_REVISION', row));
      }
    }
    results.push(c.result());
  }

  // F-31: NWD_PAGE_REVISION.PUBLISHED_BY → NWD_ADMIN.ADMIN_ID (NOT NULL)
  {
    const c = makeCollector('F-31', '페이지 게시 이력의 게시자 ID → 관리자');
    for (const row of tables.NWD_PAGE_REVISION) {
      if (!row.PUBLISHED_BY || !adminIds.has(row.PUBLISHED_BY)) {
        c.add(pkOf('NWD_PAGE_REVISION', row));
      }
    }
    results.push(c.result());
  }

  // L-01: VJ_DGT_RGD_ID_STORE.PARTNERID → VJ_DGT_PARTNERS.PARTNERID (FK 없이 로직 확인, NULL 허용)
  {
    const c = makeCollector('L-01', 'QR 대장의 제휴처 ID → 제휴처(FK 없이 로직 확인)');
    for (const row of tables.VJ_DGT_RGD_ID_STORE) {
      if (row.PARTNERID != null && !partnerIds.has(row.PARTNERID)) {
        c.add(pkOf('VJ_DGT_RGD_ID_STORE', row));
      }
    }
    results.push(c.result());
  }

  // L-02: NWD_BOARD_ATTACH.FILE_PATH · NWD_BOARD_POST.THUMBNAIL · 페이지 블록 이미지가 upload://면 NWD_FILE에 FILEID 존재
  {
    const c = makeCollector(
      'L-02',
      '게시글 첨부·대표 이미지·페이지 블록 이미지 upload:// 경로 → 업로드 파일 정보'
    );
    const UPLOAD_PREFIX = 'upload://';
    const isMissingUpload = (p: string | null | undefined): boolean => {
      if (!p?.startsWith(UPLOAD_PREFIX)) return false;
      const fid = p.slice(UPLOAD_PREFIX.length).trim();
      return !fid || !fileIds.has(fid);
    };
    for (const row of tables.NWD_BOARD_ATTACH) {
      if (isMissingUpload(row.FILE_PATH)) {
        c.add(pkOf('NWD_BOARD_ATTACH', row));
      }
    }
    for (const row of tables.NWD_BOARD_POST) {
      if (isMissingUpload(row.THUMBNAIL)) {
        c.add(pkOf('NWD_BOARD_POST', row));
      }
    }
    for (const row of tables.NWD_PAGE) {
      for (const img of collectPageImagePaths(row.DRAFT_DATA)) {
        if (isMissingUpload(img)) {
          c.add(pkOf('NWD_PAGE', row));
        }
      }
    }
    for (const row of tables.NWD_PAGE_REVISION) {
      for (const img of collectPageImagePaths(row.DATA)) {
        if (isMissingUpload(img)) {
          c.add(pkOf('NWD_PAGE_REVISION', row));
        }
      }
    }
    results.push(c.result());
  }

  // U-01: VJ_DGT_COUPON_CODE (COUPONID, VJ_DGT_RGD_ID) — 회원 ID가 있을 때만
  {
    const c = makeCollector('U-01', '쿠폰 코드 (쿠폰, 회원) 중복 없음');
    const seen = new Set<string>();
    for (const row of tables.VJ_DGT_COUPON_CODE) {
      if (row.VJ_DGT_RGD_ID == null) continue;
      const key = `${row.COUPONID}|${row.VJ_DGT_RGD_ID}`;
      if (seen.has(key)) {
        c.add(pkOf('VJ_DGT_COUPON_CODE', row));
      } else {
        seen.add(key);
      }
    }
    results.push(c.result());
  }

  // U-02: VJ_DGT_BADGE_ACQUIRE (BADGEID, VJ_DGT_RGD_ID)
  {
    const c = makeCollector('U-02', '배지 획득 (배지, 회원) 중복 없음');
    const seen = new Set<string>();
    for (const row of tables.VJ_DGT_BADGE_ACQUIRE) {
      const key = `${row.BADGEID}|${row.VJ_DGT_RGD_ID}`;
      if (seen.has(key)) {
        c.add(pkOf('VJ_DGT_BADGE_ACQUIRE', row));
      } else {
        seen.add(key);
      }
    }
    results.push(c.result());
  }

  // U-03: VJ_DGT_RGD_ID_STORE STORECODE
  {
    const c = makeCollector('U-03', 'QR 대장 TagID(STORECODE) 중복 없음');
    const seen = new Set<string>();
    for (const row of tables.VJ_DGT_RGD_ID_STORE) {
      if (seen.has(row.STORECODE)) {
        c.add(pkOf('VJ_DGT_RGD_ID_STORE', row));
      } else {
        seen.add(row.STORECODE);
      }
    }
    results.push(c.result());
  }

  // U-04: NWD_CODE (GROUP_ID, CODE)
  {
    const c = makeCollector('U-04', '공통코드 (그룹, 코드) 중복 없음');
    const seen = new Set<string>();
    for (const row of tables.NWD_CODE) {
      const key = `${row.GROUP_ID}|${row.CODE}`;
      if (seen.has(key)) {
        c.add(pkOf('NWD_CODE', row));
      } else {
        seen.add(key);
      }
    }
    results.push(c.result());
  }

  // U-05: NWD_ADMIN(ADMIN_ID) / NWD_ROLE(ROLE_ID) / NWD_ROLE_MENU(ROLE_ID, MENU_ID)
  {
    const c = makeCollector('U-05', '관리자·권한·화면 권한 기본키 중복 없음');
    const seenAdmin = new Set<string>();
    for (const row of tables.NWD_ADMIN) {
      if (seenAdmin.has(row.ADMIN_ID)) c.add(pkOf('NWD_ADMIN', row));
      else seenAdmin.add(row.ADMIN_ID);
    }
    const seenRole = new Set<string>();
    for (const row of tables.NWD_ROLE) {
      if (seenRole.has(row.ROLE_ID)) c.add(pkOf('NWD_ROLE', row));
      else seenRole.add(row.ROLE_ID);
    }
    const seenRoleMenu = new Set<string>();
    for (const row of tables.NWD_ROLE_MENU) {
      const key = `${row.ROLE_ID}|${row.MENU_ID}`;
      if (seenRoleMenu.has(key)) c.add(pkOf('NWD_ROLE_MENU', row));
      else seenRoleMenu.add(key);
    }
    results.push(c.result());
  }

  // U-06: VJ_DGT_COUPON_CODE (COUPONID, COUPON_CODE)
  {
    const c = makeCollector('U-06', '쿠폰 코드 (쿠폰, 쿠폰번호) 중복 없음');
    const seen = new Set<string>();
    for (const row of tables.VJ_DGT_COUPON_CODE) {
      const key = `${row.COUPONID}|${row.COUPON_CODE}`;
      if (seen.has(key)) {
        c.add(pkOf('VJ_DGT_COUPON_CODE', row));
      } else {
        seen.add(key);
      }
    }
    results.push(c.result());
  }

  // U-07: NWD_ADMIN EMAIL (대소문자 무시, 값이 있을 때만 — noemail의 null은 위반 아님)
  {
    const c = makeCollector('U-07', '관리자 이메일 중복 없음(대소문자 무시)');
    const seen = new Set<string>();
    for (const row of tables.NWD_ADMIN) {
      const normalized = row.EMAIL?.trim().toLowerCase();
      if (!normalized) continue;
      if (seen.has(normalized)) {
        c.add(pkOf('NWD_ADMIN', row));
      } else {
        seen.add(normalized);
      }
    }
    results.push(c.result());
  }

  // U-08: NWD_TERMS_VERSION TMVID(PK), (TERMS_TYPE, VERSION_NO) 중복 없음
  {
    const c = makeCollector('U-08', '약관 버전 ID 및 (약관 종류, 버전 번호) 중복 없음');
    const seenId = new Set<string>();
    const seenTypeVer = new Set<string>();
    for (const row of tables.NWD_TERMS_VERSION) {
      let dup = false;
      if (seenId.has(row.TMVID)) {
        dup = true;
      } else {
        seenId.add(row.TMVID);
      }
      const tvKey = `${row.TERMS_TYPE}|${row.VERSION_NO}`;
      if (seenTypeVer.has(tvKey)) {
        dup = true;
      } else {
        seenTypeVer.add(tvKey);
      }
      if (dup) {
        c.add(pkOf('NWD_TERMS_VERSION', row));
      }
    }
    results.push(c.result());
  }

  // U-09: NWD_BOARD(BOARD_ID) / NWD_BOARD_CATEGORY(CATEGORY_ID) / NWD_BOARD_POST(POSTID) / NWD_BOARD_ATTACH(ATTACHID)
  {
    const c = makeCollector('U-09', '게시판·분류·게시글·첨부 기본키 중복 없음');
    const seenBoard = new Set<string>();
    for (const row of tables.NWD_BOARD) {
      if (seenBoard.has(row.BOARD_ID)) c.add(pkOf('NWD_BOARD', row));
      else seenBoard.add(row.BOARD_ID);
    }
    const seenCat = new Set<string>();
    for (const row of tables.NWD_BOARD_CATEGORY) {
      if (seenCat.has(row.CATEGORY_ID)) c.add(pkOf('NWD_BOARD_CATEGORY', row));
      else seenCat.add(row.CATEGORY_ID);
    }
    const seenPost = new Set<string>();
    for (const row of tables.NWD_BOARD_POST) {
      if (seenPost.has(row.POSTID)) c.add(pkOf('NWD_BOARD_POST', row));
      else seenPost.add(row.POSTID);
    }
    const seenAttach = new Set<string>();
    for (const row of tables.NWD_BOARD_ATTACH) {
      if (seenAttach.has(row.ATTACHID)) c.add(pkOf('NWD_BOARD_ATTACH', row));
      else seenAttach.add(row.ATTACHID);
    }
    results.push(c.result());
  }

  // U-10: NWD_PAGE(PAGEID) / NWD_PAGE_REVISION(REVID, (PAGEID, REV_NO)) 중복 없음
  {
    const c = makeCollector('U-10', '페이지 ID·게시 이력 ID 및 (페이지, 게시본 번호) 중복 없음');
    const seenPage = new Set<string>();
    for (const row of tables.NWD_PAGE) {
      if (seenPage.has(row.PAGEID)) c.add(pkOf('NWD_PAGE', row));
      else seenPage.add(row.PAGEID);
    }
    const seenRevId = new Set<string>();
    const seenPageRev = new Set<string>();
    for (const row of tables.NWD_PAGE_REVISION) {
      let dup = false;
      if (seenRevId.has(row.REVID)) {
        dup = true;
      } else {
        seenRevId.add(row.REVID);
      }
      const prKey = `${row.PAGEID}|${row.REV_NO}`;
      if (seenPageRev.has(prKey)) {
        dup = true;
      } else {
        seenPageRev.add(prKey);
      }
      if (dup) {
        c.add(pkOf('NWD_PAGE_REVISION', row));
      }
    }
    results.push(c.result());
  }

  // U-11: NWD_MEMBER_DAILY_STAT STAT_DATE(PK) 중복 없음
  {
    const c = makeCollector('U-11', '일별 회원 집계 대상일자 중복 없음');
    const seen = new Set<string>();
    for (const row of tables.NWD_MEMBER_DAILY_STAT) {
      if (seen.has(row.STAT_DATE)) {
        c.add(row.STAT_DATE);
      } else {
        seen.add(row.STAT_DATE);
      }
    }
    results.push(c.result());
  }

  // IR-01: VJ_DGT_RGD_ID.VERIFYCNT = 그 회원의 인증 이력 수
  {
    const c = makeCollector('IR-01', '회원 인증회차 = 그 회원의 인증 이력 수');
    const actualCounts = new Map<string, number>();
    for (const v of tables.VJ_DGT_RGD_ID_VERIFICATE) {
      if (!v.VJ_DGT_RGD_ID) continue;
      actualCounts.set(v.VJ_DGT_RGD_ID, (actualCounts.get(v.VJ_DGT_RGD_ID) ?? 0) + 1);
    }
    for (const member of tables.VJ_DGT_RGD_ID) {
      const expected = actualCounts.get(member.ID) ?? 0;
      if (member.VERIFYCNT !== expected) {
        c.add(pkOf('VJ_DGT_RGD_ID', member));
      }
    }
    results.push(c.result());
  }

  // IR-02: 같은 약관 종류의 사용여부 Y·확정 버전을 VERSION_NO 순으로 놓았을 때 EFFECT_DAY가 엄격히 증가
  {
    const c = makeCollector('IR-02', '약관 확정 버전 시행일 겹침·역전 없음');
    const byType = new Map<string, (typeof tables.NWD_TERMS_VERSION)[number][]>();
    for (const row of tables.NWD_TERMS_VERSION) {
      if (row.USEYN !== 'y' || row.CONFIRMYN !== 'y') continue;
      const list = byType.get(row.TERMS_TYPE);
      if (list) list.push(row);
      else byType.set(row.TERMS_TYPE, [row]);
    }
    for (const list of byType.values()) {
      list.sort((a, b) => a.VERSION_NO - b.VERSION_NO);
      for (let i = 1; i < list.length; i++) {
        if (list[i].EFFECT_DAY <= list[i - 1].EFFECT_DAY) {
          c.add(pkOf('NWD_TERMS_VERSION', list[i]));
        }
      }
    }
    results.push(c.result());
  }

  // IR-03: 같은 약관 종류에서 사용여부 Y이고 (CONFIRMYN 'n' 또는 EFFECT_DAY > 오늘)인 버전 ≤ 1
  {
    const c = makeCollector('IR-03', '약관 종류별 미시행(작성 중·시행 예정) 버전 1개 이하');
    const todayYmd = dayjs().format('YYYYMMDD');
    const pendingByType = new Map<string, (typeof tables.NWD_TERMS_VERSION)[number][]>();
    for (const row of tables.NWD_TERMS_VERSION) {
      if (row.USEYN !== 'y') continue;
      if (row.CONFIRMYN === 'n' || row.EFFECT_DAY > todayYmd) {
        const list = pendingByType.get(row.TERMS_TYPE);
        if (list) list.push(row);
        else pendingByType.set(row.TERMS_TYPE, [row]);
      }
    }
    for (const list of pendingByType.values()) {
      if (list.length > 1) {
        list.sort((a, b) => a.VERSION_NO - b.VERSION_NO);
        for (let i = 1; i < list.length; i++) {
          c.add(pkOf('NWD_TERMS_VERSION', list[i]));
        }
      }
    }
    results.push(c.result());
  }

  // IR-04: NWD_BOARD_POST.CATEGORY_ID가 있으면 그 분류의 BOARD_ID가 게시글의 BOARD_ID와 같음
  {
    const c = makeCollector('IR-04', '게시글의 분류가 같은 게시판의 분류');
    for (const row of tables.NWD_BOARD_POST) {
      if (row.CATEGORY_ID == null) continue;
      const cat = boardCategoryById.get(row.CATEGORY_ID);
      if (cat && cat.BOARD_ID !== row.BOARD_ID) {
        c.add(pkOf('NWD_BOARD_POST', row));
      }
    }
    results.push(c.result());
  }

  // IR-05: NWD_BOARD_POST의 POST_STDT·POST_FNDT가 둘 다 있으면 POST_FNDT > POST_STDT
  {
    const c = makeCollector('IR-05', '게시글 게시 종료 일시 > 게시 시작 일시');
    for (const row of tables.NWD_BOARD_POST) {
      if (row.POST_STDT && row.POST_FNDT) {
        if (!(row.POST_FNDT > row.POST_STDT)) {
          c.add(pkOf('NWD_BOARD_POST', row));
        }
      }
    }
    results.push(c.result());
  }

  // IR-06: NWD_PAGE.PUBLISHED_REV가 있으면 그 페이지의 NWD_PAGE_REVISION에 그 REV_NO 존재
  {
    const c = makeCollector('IR-06', '페이지 현재 게시본 번호가 게시 이력에 존재');
    const revSet = new Set(
      tables.NWD_PAGE_REVISION.map((r) => `${r.PAGEID}|${r.REV_NO}`)
    );
    for (const row of tables.NWD_PAGE) {
      if (row.PUBLISHED_REV != null && !revSet.has(`${row.PAGEID}|${row.PUBLISHED_REV}`)) {
        c.add(pkOf('NWD_PAGE', row));
      }
    }
    results.push(c.result());
  }

  // IR-07: 페이지 블록 데이터(DRAFT_DATA · DATA) 구조 검증 (7.8절)
  {
    const c = makeCollector('IR-07', '페이지 블록 데이터 구조·유일 ID·카드 수 범위 유효');
    for (const row of tables.NWD_PAGE) {
      if (!isValidPageDataStructure(row.DRAFT_DATA)) {
        c.add(pkOf('NWD_PAGE', row));
      }
    }
    for (const row of tables.NWD_PAGE_REVISION) {
      if (!isValidPageDataStructure(row.DATA)) {
        c.add(pkOf('NWD_PAGE_REVISION', row));
      }
    }
    results.push(c.result());
  }

  // IR-08: 운영 시작 전 쿠폰(VJ_DGT_COUPON.STDAY > 오늘)에 발급·사용(issued·used) 코드 없음 (wait는 허용)
  {
    const c = makeCollector('IR-08', '운영 시작 전 쿠폰에 발급·사용 코드 없음');
    const todayYmd = dayjs().format('YYYYMMDD');
    const upcomingCouponIds = new Set(
      tables.VJ_DGT_COUPON.filter((cp) => cp.STDAY > todayYmd).map((cp) => cp.COUPONID)
    );
    for (const row of tables.VJ_DGT_COUPON_CODE) {
      if (
        upcomingCouponIds.has(row.COUPONID) &&
        (row.CODE_STATUS === 'issued' || row.CODE_STATUS === 'used')
      ) {
        c.add(pkOf('VJ_DGT_COUPON_CODE', row));
      }
    }
    results.push(c.result());
  }

  // IR-09: NWD_MEMBER_DAILY_STAT 각 행의 JOIN_CNT·WITHDRAW_CNT·TOTAL_CNT = 회원 테이블로 다시 센 값
  {
    const c = makeCollector('IR-09', '일별 회원 집계 = 회원 테이블로 다시 센 값');
    for (const row of tables.NWD_MEMBER_DAILY_STAT) {
      const expected = computeMemberDailyStat(tables.VJ_DGT_RGD_ID, row.STAT_DATE);
      if (
        row.JOIN_CNT !== expected.JOIN_CNT ||
        row.WITHDRAW_CNT !== expected.WITHDRAW_CNT ||
        row.TOTAL_CNT !== expected.TOTAL_CNT
      ) {
        c.add(row.STAT_DATE);
      }
    }
    results.push(c.result());
  }

  // IR-10: 일별 회원 집계 연속성 — 모든 STAT_DATE < 오늘, 빠진 날 없음,
  //        이어지는 두 날에 TOTAL_CNT(D) = TOTAL_CNT(D-1) + JOIN_CNT(D) - WITHDRAW_CNT(D)
  {
    const c = makeCollector(
      'IR-10',
      '일별 회원 집계 연속성(오늘 이전·빠진 날 없음·총 보유수 연속)'
    );
    const todayYmd = dayjs().format('YYYYMMDD');
    const byDate = new Map<string, (typeof tables.NWD_MEMBER_DAILY_STAT)[number]>();

    for (const row of tables.NWD_MEMBER_DAILY_STAT) {
      const validFormat =
        /^\d{8}$/.test(row.STAT_DATE) &&
        dayjs(row.STAT_DATE).isValid() &&
        dayjs(row.STAT_DATE).format('YYYYMMDD') === row.STAT_DATE;
      if (!validFormat || row.STAT_DATE >= todayYmd) {
        c.add(row.STAT_DATE);
      }
      if (validFormat && !byDate.has(row.STAT_DATE)) {
        byDate.set(row.STAT_DATE, row);
      }
    }

    const sortedDates = Array.from(byDate.keys()).sort();
    for (let i = 1; i < sortedDates.length; i++) {
      const prevDate = sortedDates[i - 1];
      const currDate = sortedDates[i];
      const prevRow = byDate.get(prevDate)!;
      const currRow = byDate.get(currDate)!;

      let cursor = dayjs(prevDate).startOf('day').add(1, 'day');
      let hasGap = false;
      while (cursor.format('YYYYMMDD') < currDate) {
        hasGap = true;
        c.add(cursor.format('YYYYMMDD'));
        cursor = cursor.add(1, 'day');
      }

      if (!hasGap) {
        const expectedTotal = prevRow.TOTAL_CNT + currRow.JOIN_CNT - currRow.WITHDRAW_CNT;
        if (currRow.TOTAL_CNT !== expectedTotal) {
          c.add(currDate);
        }
      }
    }
    results.push(c.result());
  }

  // IR-11: VJ_DGT_RGD_ID.WITHDRAWN_AT이 있으면 CREATED <= WITHDRAWN_AT <= 지금
  {
    const c = makeCollector('IR-11', '회원 탈퇴일시 ≥ 가입일시이고 현재 시각 이전');
    const nowMs = Date.now();
    for (const member of tables.VJ_DGT_RGD_ID) {
      if (member.WITHDRAWN_AT == null) continue;
      const createdDay = dayjs(member.CREATED);
      const withdrawnDay = dayjs(member.WITHDRAWN_AT);
      if (
        !createdDay.isValid() ||
        !withdrawnDay.isValid() ||
        withdrawnDay.valueOf() < createdDay.valueOf() ||
        withdrawnDay.valueOf() > nowMs
      ) {
        c.add(member.ID);
      }
    }
    results.push(c.result());
  }

  // IR-12: 탈퇴 회원 개인 식별 저장값('탈퇴회원'·'*') 및 쿠폰 코드·배지 획득 스냅샷
  {
    const c = makeCollector(
      'IR-12',
      "탈퇴 회원 개인 식별 저장값('탈퇴회원'·'*') 및 쿠폰·배지 스냅샷"
    );
    const withdrawnMemberIds = new Set<string>();

    for (const member of tables.VJ_DGT_RGD_ID) {
      const isWithdrawn = member.WITHDRAWN_AT != null;
      if (isWithdrawn) {
        withdrawnMemberIds.add(member.ID);
        const validWithdrawn =
          member.NAME === WITHDRAWN_NAME &&
          member.GENDER === ERASED &&
          member.BIRTHYEAR === ERASED &&
          member.MOBILE === ERASED &&
          member.REGION === ERASED &&
          member.NATION === ERASED &&
          member.MARKETING_AGREE === null &&
          member.MARKETING_AGREED_AT === null;
        if (!validWithdrawn) {
          c.add(member.ID);
        }
      } else {
        const hasErasedMarker =
          member.NAME === WITHDRAWN_NAME ||
          member.GENDER === ERASED ||
          member.BIRTHYEAR === ERASED ||
          member.MOBILE === ERASED ||
          member.REGION === ERASED ||
          member.NATION === ERASED;
        if (hasErasedMarker) {
          c.add(member.ID);
        }
      }
    }

    for (const code of tables.VJ_DGT_COUPON_CODE) {
      if (code.VJ_DGT_RGD_ID != null && withdrawnMemberIds.has(code.VJ_DGT_RGD_ID)) {
        if (code.USER_NAME !== WITHDRAWN_NAME) {
          c.add(pkOf('VJ_DGT_COUPON_CODE', code));
        }
      }
    }

    for (const acq of tables.VJ_DGT_BADGE_ACQUIRE) {
      if (withdrawnMemberIds.has(acq.VJ_DGT_RGD_ID)) {
        if (acq.USER_NAME !== WITHDRAWN_NAME || acq.USER_PHONE !== ERASED) {
          c.add(pkOf('VJ_DGT_BADGE_ACQUIRE', acq));
        }
      }
    }

    results.push(c.result());
  }

  return results;
}
