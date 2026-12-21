import dayjs from 'dayjs';
import { FIXED_MENU_IDS } from '../app/menuIds';
import {
  BLOCK_TYPES,
  normalizeLangItems,
  SECTION_BACKGROUNDS,
  type PageData,
} from './pageSchema';
import { computeMemberDailyStat } from './queries/computeMemberDailyStat';
import { pkOf, TABLE_META, TABLE_ORDER } from './tableMeta';
import { ERASED, WITHDRAWN_NAME, type Audit, type DbTables, type LangCd } from './types';

const VALID_BLOCK_TYPE_SET = new Set<string>(BLOCK_TYPES);
const VALID_BACKGROUND_SET = new Set<string>(SECTION_BACKGROUNDS);
const LANG_CODES: readonly LangCd[] = ['kr', 'en', 'jp', 'cn', 'zh'];
const VALID_LANG_SET = new Set<string>(LANG_CODES);
const VALID_STAT_OWNER_TYPE_SET = new Set<string>(['public', 'private', 'event']);

function isValidYmdDate(val: string | null | undefined): boolean {
  if (typeof val !== 'string' || !/^\d{8}$/.test(val)) return false;
  const d = dayjs(val);
  return d.isValid() && d.format('YYYYMMDD') === val;
}

function isValidStatAmount(val: number | null): boolean {
  return (
    val === null ||
    (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 10_000_000)
  );
}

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
    } else if (sec.type === 'bannerSlide') {
      const li = normalizeLangItems(sec.langItems);
      for (const lang of LANG_CODES) {
        for (const item of li[lang]) {
          if (item?.image) paths.push(item.image);
        }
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
    } else if (sec.type === 'bannerSlide' || sec.type === 'themeList') {
      const li = (sec as { langItems?: unknown }).langItems;
      if (!li || typeof li !== 'object' || Array.isArray(li)) return false;
      const liObj = li as Record<string, unknown>;
      const keys = Object.keys(liObj);
      if (keys.length !== LANG_CODES.length) return false;
      const maxPerLang = sec.type === 'bannerSlide' ? 20 : 30;
      for (const lang of LANG_CODES) {
        const arr = liObj[lang];
        if (!Array.isArray(arr) || arr.length > maxPerLang) return false;
        for (const rawItem of arr) {
          if (!rawItem || typeof rawItem !== 'object') return false;
          const item = rawItem as {
            id?: unknown;
            startDate?: unknown;
            endDate?: unknown;
          };
          if (
            typeof item.id !== 'string' ||
            !item.id.trim() ||
            seenItemIds.has(item.id)
          ) {
            return false;
          }
          seenItemIds.add(item.id);
          const sd = item.startDate;
          const ed = item.endDate;
          if (sd !== null && !isValidYmdDate(sd as string)) return false;
          if (ed !== null && !isValidYmdDate(ed as string)) return false;
          if (sd !== null && ed !== null && (sd as string) > (ed as string)) {
            return false;
          }
          if (sec.type === 'themeList' && (sd === null) !== (ed === null)) {
            return false;
          }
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
 * F-01~F-44 (F-14 폐지), L-01~L-02, U-01~U-13, IR-01~IR-22
 */
export function runIntegrityChecks(
  tables: DbTables,
  menuIdList: readonly string[] = FIXED_MENU_IDS
): IntegrityCheckResult[] {
  const memberIds = new Set(tables.VJ_DGT_RGD_ID.map((r) => r.ID));
  const partnerIds = new Set(tables.VJ_DGT_PARTNERS.map((r) => r.PARTNERID));
  const storeCodes = new Set(tables.VJ_DGT_RGD_ID_STORE.map((r) => r.STORECODE));
  const verifIds = new Set(tables.VJ_DGT_RGD_ID_VERIFICATE.map((r) => r.ID));
  const aprvReqIds = new Set(tables.VJ_DGT_RGD_ID_APRV_REQ.map((r) => r.APRV_REQ_ID));
  const acquireIds = new Set(tables.VJ_DGT_BADGE_ACQUIRE.map((r) => r.ACQUIREID));
  const grantIds = new Set(tables.NWD_POINT_GRANT.map((r) => r.GRANTID));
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
  const statProgramIds = new Set(tables.NWD_STAT_PROGRAM.map((r) => r.PROGRAM_ID));

  const codeSet = (groupId: string): Set<string> =>
    new Set(tables.NWD_CODE.filter((c) => c.GROUP_ID === groupId).map((c) => c.CODE));

  const spotCatCodes = codeSet('nowdaSpotCategory');
  const aprvReqTypeCodes = codeSet('aprvReqType');
  const aprvReqFromTypeCodes = codeSet('aprvReqFromType');
  const termsTypeCodes = codeSet('termsType');
  const pointTypeCodes = codeSet('pointType');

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

  // F-03: VJ_DGT_RGD_ID_VERIFICATE.STORECODE → VJ_DGT_RGD_ID_STORE.STORECODE
  // [D-42] 관리자 등록(STORECODE null)은 검사하지 않는다. 앱 인증은 필수(IR-17)
  {
    const c = makeCollector('F-03', '인증 이력의 가맹점코드 → QR 대장');
    for (const row of tables.VJ_DGT_RGD_ID_VERIFICATE) {
      if (row.STORECODE != null && !storeCodes.has(row.STORECODE)) {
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

  // F-16: VJ_DGT_PARTNERS.CONTENTSID → MOCK_VJ_CONTENTS (NULL 허용, D-45로 테마 항목은 IR-22로 이관)
  {
    const c = makeCollector('F-16', '제휴처의 콘텐츠 ID → 비짓제주 콘텐츠');
    for (const row of tables.VJ_DGT_PARTNERS) {
      if (row.CONTENTSID != null && !contentIds.has(row.CONTENTSID)) {
        c.add(pkOf('VJ_DGT_PARTNERS', row));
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

  // F-32~F-41 [D-42]: 포인트 부여내역(NWD_POINT_GRANT)·변경 이력(NWD_POINT_GRANT_LOG)의 참조 대상이 실제로 있다
  // (null 허용 컬럼은 값이 있을 때만 확인)
  {
    const c32 = makeCollector('F-32', '포인트 부여내역의 회원 ID → 발급 회원');
    const c33 = makeCollector('F-33', '포인트 부여내역의 포인트 종류 → 공통코드(pointType)');
    const c34 = makeCollector('F-34', '포인트 부여내역의 제휴처 ID → 제휴처');
    const c35 = makeCollector('F-35', '포인트 부여내역의 인증 이력 ID → 인증 이력');
    const c36 = makeCollector('F-36', '포인트 부여내역의 신청 ID → 고향사랑 신청');
    const c37 = makeCollector('F-37', '포인트 부여내역의 배지 ID → 배지 정책');
    const c38 = makeCollector('F-38', '포인트 부여내역의 배지 획득 ID → 배지 획득');
    const c39 = makeCollector('F-39', '포인트 부여내역의 부여 관리자 → 관리자');
    const c40 = makeCollector('F-40', '변경 이력의 부여 내역 ID → 포인트 부여내역');
    const c41 = makeCollector('F-41', '변경 이력의 관리자 → 관리자');
    for (const g of tables.NWD_POINT_GRANT) {
      const pk = pkOf('NWD_POINT_GRANT', g);
      if (!g.VJ_DGT_RGD_ID || !memberIds.has(g.VJ_DGT_RGD_ID)) c32.add(pk);
      if (!g.POINT_TYPE || !pointTypeCodes.has(g.POINT_TYPE)) c33.add(pk);
      if (g.PARTNERID != null && !partnerIds.has(g.PARTNERID)) c34.add(pk);
      if (g.VERIFICATE_ID != null && !verifIds.has(g.VERIFICATE_ID)) c35.add(pk);
      if (g.APRV_REQ_ID != null && !aprvReqIds.has(g.APRV_REQ_ID)) c36.add(pk);
      if (g.BADGEID != null && !badgeIds.has(g.BADGEID)) c37.add(pk);
      if (g.ACQUIREID != null && !acquireIds.has(g.ACQUIREID)) c38.add(pk);
      if (g.GRANTED_BY != null && !adminIds.has(g.GRANTED_BY)) c39.add(pk);
    }
    for (const l of tables.NWD_POINT_GRANT_LOG) {
      const pk = pkOf('NWD_POINT_GRANT_LOG', l);
      if (!l.GRANTID || !grantIds.has(l.GRANTID)) c40.add(pk);
      if (!l.ADMIN_ID || !adminIds.has(l.ADMIN_ID)) c41.add(pk);
    }
    results.push(
      c32.result(),
      c33.result(),
      c34.result(),
      c35.result(),
      c36.result(),
      c37.result(),
      c38.result(),
      c39.result(),
      c40.result(),
      c41.result()
    );
  }

  // F-42 [D-44]: NWD_STAT_PARTNER.PARTNERID → VJ_DGT_PARTNERS.PARTNERID (NOT NULL)
  {
    const c = makeCollector('F-42', '제휴처 통계 속성의 제휴처 ID → 제휴처');
    for (const row of tables.NWD_STAT_PARTNER) {
      if (!row.PARTNERID || !partnerIds.has(row.PARTNERID)) {
        c.add(pkOf('NWD_STAT_PARTNER', row));
      }
    }
    results.push(c.result());
  }

  // F-43 [D-44]: NWD_STAT_PROGRAM_PARTNER.PROGRAM_ID → NWD_STAT_PROGRAM.PROGRAM_ID (NOT NULL)
  {
    const c = makeCollector('F-43', '특화프로그램 참여업체의 프로그램 ID → 특화프로그램');
    for (const row of tables.NWD_STAT_PROGRAM_PARTNER) {
      if (!row.PROGRAM_ID || !statProgramIds.has(row.PROGRAM_ID)) {
        c.add(pkOf('NWD_STAT_PROGRAM_PARTNER', row));
      }
    }
    results.push(c.result());
  }

  // F-44 [D-44]: NWD_STAT_PROGRAM_PARTNER.PARTNERID → VJ_DGT_PARTNERS.PARTNERID (NOT NULL)
  {
    const c = makeCollector('F-44', '특화프로그램 참여업체의 제휴처 ID → 제휴처');
    for (const row of tables.NWD_STAT_PROGRAM_PARTNER) {
      if (!row.PARTNERID || !partnerIds.has(row.PARTNERID)) {
        c.add(pkOf('NWD_STAT_PROGRAM_PARTNER', row));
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

  // U-12 [D-42]: NWD_POINT_GRANT GRANTID(PK) / NWD_POINT_GRANT_LOG LOGID(PK) 중복 없음,
  // VERIFICATE_ID·APRV_REQ_ID·ACQUIREID는 값이 있을 때 각각 테이블 전체에서 중복 없음(삭제된 내역 포함)
  {
    const c = makeCollector(
      'U-12',
      '포인트 부여내역 ID·변경 이력 ID 중복 없음, 인증 이력·신청·배지 획득 연결은 내역 1건씩'
    );
    const seenGrant = new Set<string>();
    const seenVerif = new Set<string>();
    const seenAprv = new Set<string>();
    const seenAcq = new Set<string>();
    for (const g of tables.NWD_POINT_GRANT) {
      let dup = false;
      if (seenGrant.has(g.GRANTID)) dup = true;
      else seenGrant.add(g.GRANTID);
      if (g.VERIFICATE_ID != null) {
        if (seenVerif.has(g.VERIFICATE_ID)) dup = true;
        else seenVerif.add(g.VERIFICATE_ID);
      }
      if (g.APRV_REQ_ID != null) {
        if (seenAprv.has(g.APRV_REQ_ID)) dup = true;
        else seenAprv.add(g.APRV_REQ_ID);
      }
      if (g.ACQUIREID != null) {
        if (seenAcq.has(g.ACQUIREID)) dup = true;
        else seenAcq.add(g.ACQUIREID);
      }
      if (dup) c.add(g.GRANTID);
    }
    const seenLog = new Set<string>();
    for (const l of tables.NWD_POINT_GRANT_LOG) {
      if (seenLog.has(l.LOGID)) c.add(l.LOGID);
      else seenLog.add(l.LOGID);
    }
    results.push(c.result());
  }

  // U-13 [D-44]: NWD_STAT_PARTNER(PARTNERID) / NWD_STAT_PROGRAM(PROGRAM_ID, 사용여부 y끼리 PROGRAM_NAME) /
  // NWD_STAT_PROGRAM_PARTNER(PROGRAM_ID, PARTNERID) / NWD_STAT_SETTING(SETTING_ID) 중복 없음
  {
    const c = makeCollector('U-13', '통계 설정 기본키 및 사용 중 특화프로그램명 중복 없음');
    const seenStatPartner = new Set<string>();
    for (const row of tables.NWD_STAT_PARTNER) {
      if (seenStatPartner.has(row.PARTNERID)) c.add(pkOf('NWD_STAT_PARTNER', row));
      else seenStatPartner.add(row.PARTNERID);
    }
    const seenProgramId = new Set<string>();
    const seenActiveProgramName = new Set<string>();
    for (const row of tables.NWD_STAT_PROGRAM) {
      let dup = false;
      if (seenProgramId.has(row.PROGRAM_ID)) {
        dup = true;
      } else {
        seenProgramId.add(row.PROGRAM_ID);
      }
      if (row.USEYN === 'y') {
        const nameKey = row.PROGRAM_NAME.trim();
        if (seenActiveProgramName.has(nameKey)) {
          dup = true;
        } else {
          seenActiveProgramName.add(nameKey);
        }
      }
      if (dup) c.add(pkOf('NWD_STAT_PROGRAM', row));
    }
    const seenProgPartner = new Set<string>();
    for (const row of tables.NWD_STAT_PROGRAM_PARTNER) {
      const key = `${row.PROGRAM_ID}|${row.PARTNERID}`;
      if (seenProgPartner.has(key)) c.add(pkOf('NWD_STAT_PROGRAM_PARTNER', row));
      else seenProgPartner.add(key);
    }
    const seenSetting = new Set<string>();
    for (const row of tables.NWD_STAT_SETTING) {
      if (seenSetting.has(row.SETTING_ID)) c.add(pkOf('NWD_STAT_SETTING', row));
      else seenSetting.add(row.SETTING_ID);
    }
    results.push(c.result());
  }

  // IR-01: VJ_DGT_RGD_ID.VERIFYCNT = 그 회원의 정상(USEYN 'Y') 인증 이력 수 [D-42]
  {
    const c = makeCollector('IR-01', '회원 인증회차 = 그 회원의 정상 인증 이력 수');
    const actualCounts = new Map<string, number>();
    for (const v of tables.VJ_DGT_RGD_ID_VERIFICATE) {
      if (!v.VJ_DGT_RGD_ID || v.USEYN !== 'Y') continue;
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

  // IR-07: 페이지 블록 데이터(DRAFT_DATA · DATA) 구조 검증 (7.8절 · D-45)
  {
    const c = makeCollector(
      'IR-07',
      '페이지 블록 데이터 구조·유일 ID·카드/항목 수·기간 유효'
    );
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

  // IR-13 [D-42]: 모든 회원(탈퇴 회원 포함)의 JEJULOVEPOINT = 그 회원의 정상(USEYN 'y') 원장 POINT 합
  {
    const c = makeCollector('IR-13', '회원 제주사랑포인트 = 정상 포인트 부여내역 POINT 합');
    const sums = new Map<string, number>();
    for (const g of tables.NWD_POINT_GRANT) {
      if (g.USEYN !== 'y') continue;
      sums.set(g.VJ_DGT_RGD_ID, (sums.get(g.VJ_DGT_RGD_ID) ?? 0) + g.POINT);
    }
    for (const member of tables.VJ_DGT_RGD_ID) {
      if (member.JEJULOVEPOINT !== (sums.get(member.ID) ?? 0)) {
        c.add(pkOf('VJ_DGT_RGD_ID', member));
      }
    }
    results.push(c.result());
  }

  // IR-14 [D-42]: 원장 내역의 종류·방식·연결이 맞다
  {
    const c = makeCollector('IR-14', '포인트 부여내역의 종류·방식·연결 규칙');
    const memberMap = new Map(tables.VJ_DGT_RGD_ID.map((m) => [m.ID, m]));
    const verifMap = new Map(tables.VJ_DGT_RGD_ID_VERIFICATE.map((v) => [v.ID, v]));
    const acquireMap = new Map(tables.VJ_DGT_BADGE_ACQUIRE.map((a) => [a.ACQUIREID, a]));
    const aprvMap = new Map(tables.VJ_DGT_RGD_ID_APRV_REQ.map((r) => [r.APRV_REQ_ID, r]));
    const nowStrIr = dayjs().format('YYYY-MM-DD HH:mm:ss');

    for (const g of tables.NWD_POINT_GRANT) {
      let ok = true;
      const member = memberMap.get(g.VJ_DGT_RGD_ID);

      if (!Number.isInteger(g.POINT) || g.POINT < 1 || g.POINT > 100000) ok = false;

      if (g.POINT_TYPE === 'VISIT') {
        if (g.PARTNERID == null) ok = false;
      } else if (g.POINT_TYPE === 'BADGE') {
        if (g.BADGEID == null) ok = false;
      } else if (g.POINT_TYPE === 'TAMNA' || g.POINT_TYPE === 'HOMETOWN') {
        if (g.PARTNERID != null || g.BADGEID != null) ok = false;
      } else if (g.POINT_TYPE === 'PLEDGE') {
        // [D-43] 가입 서약은 대상·출처 컬럼이 모두 null
        if (
          g.PARTNERID != null ||
          g.BADGEID != null ||
          g.VERIFICATE_ID != null ||
          g.APRV_REQ_ID != null ||
          g.ACQUIREID != null
        ) {
          ok = false;
        }
      }

      if (g.GRANT_METHOD === 'auto') {
        if (g.GRANTED_BY != null) ok = false;
        if (g.POINT_TYPE === 'VISIT') {
          const v = g.VERIFICATE_ID ? verifMap.get(g.VERIFICATE_ID) : undefined;
          if (
            !v ||
            v.REG_TYPE !== 'app' ||
            v.VJ_DGT_RGD_ID !== g.VJ_DGT_RGD_ID ||
            v.PARTNERID !== g.PARTNERID
          ) {
            ok = false;
          }
        } else if (g.POINT_TYPE === 'BADGE') {
          const a = g.ACQUIREID ? acquireMap.get(g.ACQUIREID) : undefined;
          if (!a || a.VJ_DGT_RGD_ID !== g.VJ_DGT_RGD_ID || a.BADGEID !== g.BADGEID) ok = false;
        }
      } else if (g.GRANT_METHOD === 'approval') {
        const r = g.APRV_REQ_ID ? aprvMap.get(g.APRV_REQ_ID) : undefined;
        if (
          g.POINT_TYPE !== 'HOMETOWN' ||
          !r ||
          r.APRV_STS !== 'APRV' ||
          r.VJ_DGT_RGD_ID !== g.VJ_DGT_RGD_ID
        ) {
          ok = false;
        }
      } else if (g.GRANT_METHOD === 'manual') {
        if (g.APRV_REQ_ID != null || g.ACQUIREID != null) ok = false;
        if (g.POINT_TYPE === 'VISIT') {
          const v = g.VERIFICATE_ID ? verifMap.get(g.VERIFICATE_ID) : undefined;
          if (!v || v.REG_TYPE !== 'admin') ok = false;
        } else if (g.VERIFICATE_ID != null) {
          ok = false;
        }
        if (!g.GRANTED_BY || !g.MEMO) ok = false;
      }

      if (!member || g.GRANT_AT < member.CREATED || g.GRANT_AT > nowStrIr) {
        ok = false;
      } else if (member.WITHDRAWN_AT && g.GRANT_AT > member.WITHDRAWN_AT) {
        ok = false;
      }

      if (!ok) c.add(g.GRANTID);
    }
    results.push(c.result());
  }

  // IR-15 [D-42, Q-PNT-05]: 회원·연도(GRANT_AT의 연도)별 정상 탐나는전 내역은 20건 이하
  {
    const c = makeCollector('IR-15', '회원·연도별 정상 탐나는전 적립 20건 이하');
    const counts = new Map<string, number>();
    for (const g of tables.NWD_POINT_GRANT) {
      if (g.POINT_TYPE !== 'TAMNA' || g.USEYN !== 'y') continue;
      const key = `${g.VJ_DGT_RGD_ID}:${g.GRANT_AT.slice(0, 4)}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    for (const [key, n] of counts) {
      if (n > 20) c.add(key);
    }
    results.push(c.result());
  }

  // IR-16 [D-42]: 삭제 내역(USEYN 'n')마다 delete 이력 정확히 1건, delete 이력이 있으면 USEYN 'n',
  // 가장 최근 이력의 AFTER = 내역의 지금 값
  {
    const c = makeCollector('IR-16', '삭제 내역의 변경 이력과 지금 값의 연결');
    const logsByGrant = new Map<string, typeof tables.NWD_POINT_GRANT_LOG>();
    for (const l of tables.NWD_POINT_GRANT_LOG) {
      const list = logsByGrant.get(l.GRANTID);
      if (list) list.push(l);
      else logsByGrant.set(l.GRANTID, [l]);
    }
    for (const g of tables.NWD_POINT_GRANT) {
      const list = logsByGrant.get(g.GRANTID) ?? [];
      const deleteCount = list.filter((l) => l.ACTION === 'delete').length;
      let ok = true;
      if (g.USEYN === 'n' && deleteCount !== 1) ok = false;
      if (deleteCount > 0 && g.USEYN !== 'n') ok = false;
      if (list.length > 0) {
        const latest = [...list].sort((a, b) => {
          if (a.CREATED !== b.CREATED) return a.CREATED < b.CREATED ? -1 : 1;
          return a.LOGID < b.LOGID ? -1 : a.LOGID > b.LOGID ? 1 : 0;
        })[list.length - 1];
        const after = latest.AFTER;
        if (
          after.POINT !== g.POINT ||
          after.PARTNERID !== g.PARTNERID ||
          after.BADGEID !== g.BADGEID ||
          after.MEMO !== g.MEMO ||
          after.USEYN !== g.USEYN
        ) {
          ok = false;
        }
      }
      if (!ok) c.add(g.GRANTID);
    }
    results.push(c.result());
  }

  // IR-17 [D-42, Q-PNT-02]: 인증 이력의 등록 구분과 원장이 짝을 이룬다
  {
    const c = makeCollector('IR-17', '인증 이력의 등록 구분(앱 인증·관리자 등록)과 포인트 부여내역의 짝');
    const grantsByVerif = new Map<string, typeof tables.NWD_POINT_GRANT>();
    for (const g of tables.NWD_POINT_GRANT) {
      if (!g.VERIFICATE_ID) continue;
      const list = grantsByVerif.get(g.VERIFICATE_ID);
      if (list) list.push(g);
      else grantsByVerif.set(g.VERIFICATE_ID, [g]);
    }
    for (const v of tables.VJ_DGT_RGD_ID_VERIFICATE) {
      let ok = true;
      if (v.REG_TYPE === 'app') {
        if (v.USEYN !== 'Y' || !v.STORECODE) ok = false;
      } else if (v.REG_TYPE === 'admin') {
        if (v.STORECODE != null) ok = false;
        const list = grantsByVerif.get(v.ID) ?? [];
        if (list.length !== 1) {
          ok = false;
        } else {
          const g = list[0];
          if (
            g.POINT_TYPE !== 'VISIT' ||
            g.GRANT_METHOD !== 'manual' ||
            g.VJ_DGT_RGD_ID !== v.VJ_DGT_RGD_ID ||
            g.PARTNERID !== v.PARTNERID ||
            g.POINT !== v.JEJULOVEPOINT ||
            g.GRANT_AT !== v.CREATED ||
            (g.USEYN === 'y' && v.USEYN !== 'Y') ||
            (g.USEYN === 'n' && v.USEYN !== 'N')
          ) {
            ok = false;
          }
        }
      } else {
        ok = false;
      }
      if (!ok) c.add(pkOf('VJ_DGT_RGD_ID_VERIFICATE', v));
    }
    results.push(c.result());
  }

  // IR-18 [D-42, A-09]: 모든 회원의 LVL = min(10, floor(VERIFYCNT / 3))
  {
    const c = makeCollector('IR-18', '회원 레벨 = min(10, 인증회차 ÷ 3의 몫)');
    for (const member of tables.VJ_DGT_RGD_ID) {
      if (member.LVL !== Math.min(10, Math.floor(member.VERIFYCNT / 3))) {
        c.add(pkOf('VJ_DGT_RGD_ID', member));
      }
    }
    results.push(c.result());
  }

  // IR-19 [D-43]: 가입 서약은 회원당 1회 — 정상 내역 1건 이하, 자동 내역은 삭제분 포함 1건 이하, 자동 내역의 GRANT_AT = 회원 CREATED
  {
    const c = makeCollector('IR-19', '가입 서약 포인트 회원당 1회');
    const memberCreated = new Map(tables.VJ_DGT_RGD_ID.map((m) => [m.ID, m.CREATED]));
    const activeCnt = new Map<string, number>();
    const autoCnt = new Map<string, number>();
    const bad = new Set<string>();
    for (const g of tables.NWD_POINT_GRANT) {
      if (g.POINT_TYPE !== 'PLEDGE') continue;
      if (g.USEYN === 'y') activeCnt.set(g.VJ_DGT_RGD_ID, (activeCnt.get(g.VJ_DGT_RGD_ID) ?? 0) + 1);
      if (g.GRANT_METHOD === 'auto') {
        autoCnt.set(g.VJ_DGT_RGD_ID, (autoCnt.get(g.VJ_DGT_RGD_ID) ?? 0) + 1);
        if (g.GRANT_AT !== memberCreated.get(g.VJ_DGT_RGD_ID)) bad.add(g.VJ_DGT_RGD_ID);
      }
    }
    for (const [id, n] of activeCnt) if (n > 1) bad.add(id);
    for (const [id, n] of autoCnt) if (n > 1) bad.add(id);
    for (const id of bad) c.add(id);
    results.push(c.result());
  }

  // IR-20 [D-44]: NWD_STAT_PARTNER 운영 구분·단가 3칸 범위, NWD_STAT_PROGRAM_PARTNER 참여 시작일 형식 유효
  {
    const c = makeCollector(
      'IR-20',
      '제휴처 통계 속성(운영 구분·단가) 및 특화프로그램 참여 시작일 형식 유효'
    );
    for (const row of tables.NWD_STAT_PARTNER) {
      const ownerOk =
        row.OWNER_TYPE === null || VALID_STAT_OWNER_TYPE_SET.has(row.OWNER_TYPE);
      const amtOk =
        isValidStatAmount(row.BENEFIT_AMT) &&
        isValidStatAmount(row.SPEND_AMT) &&
        isValidStatAmount(row.EXPECTED_AMT);
      if (!ownerOk || !amtOk) {
        c.add(pkOf('NWD_STAT_PARTNER', row));
      }
    }
    for (const row of tables.NWD_STAT_PROGRAM_PARTNER) {
      if (row.START_DATE !== null && !isValidYmdDate(row.START_DATE)) {
        c.add(pkOf('NWD_STAT_PROGRAM_PARTNER', row));
      }
    }
    results.push(c.result());
  }

  // IR-21 [D-44]: NWD_STAT_SETTING에 STEP2 행 정확히 1개 및 기준값 유효
  {
    const c = makeCollector(
      'IR-21',
      '통계 기준값(STEP2) 1행 존재 및 횟수·시작일·운영 구분·스팟 분류 유효'
    );
    const step2Rows = tables.NWD_STAT_SETTING.filter((r) => r.SETTING_ID === 'STEP2');
    if (step2Rows.length !== 1) {
      c.add('STEP2');
    }
    for (const row of step2Rows) {
      const minCntOk =
        typeof row.STEP2_MIN_COUNT === 'number' &&
        Number.isInteger(row.STEP2_MIN_COUNT) &&
        row.STEP2_MIN_COUNT >= 1 &&
        row.STEP2_MIN_COUNT <= 100;
      const startOk = isValidYmdDate(row.STEP2_START);

      const ownerRaw =
        typeof row.STEP2_OWNER_TYPES === 'string' ? row.STEP2_OWNER_TYPES.trim() : '';
      const ownerTokens = ownerRaw === '' ? [] : ownerRaw.split(',').map((s) => s.trim());
      const ownersOk =
        ownerTokens.length >= 1 &&
        ownerTokens.every((t) => VALID_STAT_OWNER_TYPE_SET.has(t));

      const catRaw =
        typeof row.STEP2_CATEGORIES === 'string' ? row.STEP2_CATEGORIES.trim() : '';
      let catsOk = true;
      if (catRaw !== '') {
        const catTokens = catRaw.split(',').map((s) => s.trim());
        catsOk = catTokens.every((t) => t !== '' && t !== 'etc' && spotCatCodes.has(t));
      }

      if (!minCntOk || !startOk || !ownersOk || !catsOk) {
        c.add(pkOf('NWD_STAT_SETTING', row));
      }
    }
    results.push(c.result());
  }

  // IR-22 [D-45]: 페이지 블록 데이터(작성 중·모든 게시본)의 테마여행 항목 contentsId가 값이 있으면 MOCK_VJ_CONTENTS에 존재
  {
    const c = makeCollector('IR-22', '테마여행 블록 항목의 콘텐츠 ID → 비짓제주 콘텐츠');
    const checkPageThemes = (
      pageId: string,
      data: PageData | null | undefined
    ) => {
      if (!data || !Array.isArray(data.sections)) return;
      for (const sec of data.sections) {
        if (!sec || sec.type !== 'themeList') continue;
        const li = normalizeLangItems(sec.langItems);
        for (const lang of LANG_CODES) {
          for (const item of li[lang]) {
            if (
              item?.contentsId != null &&
              item.contentsId !== '' &&
              !contentIds.has(item.contentsId)
            ) {
              c.add(`${pageId}:${sec.id}:${item.id}`);
            }
          }
        }
      }
    };
    for (const row of tables.NWD_PAGE) {
      checkPageThemes(row.PAGEID, row.DRAFT_DATA);
    }
    for (const row of tables.NWD_PAGE_REVISION) {
      checkPageThemes(row.PAGEID, row.DATA);
    }
    results.push(c.result());
  }

  return results;
}
