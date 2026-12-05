import { useAuthStore } from '../../app/authStore';
import { byteLength, bytesHint } from '../../components/ByteLimitInput';
import { isYmdRangeReversed } from '../../components/YmdRangeInput';
import { useDb } from '../../data/db';
import type {
  DbTables,
  IssueType,
  LangCd,
  VjDgtCoupon,
  VjDgtCouponCode,
  YN,
} from '../../data/types';
import { nowStr } from '../../lib/format';
import { LANGS } from '../../lib/langs';
import { isHttpUrl, LINK_FORMAT_MSG, requiredMsg } from '../../lib/messages';

export const COMMON_CODE_REGEX = /^[A-Z0-9-]{2,50}$/;
export const COMMON_CODE_FORMAT_MSG = '영문 대문자·숫자·하이픈 2~50자로 입력하세요.';
export const EXPOSED_LANG_COUPON_NAME_MSG = '노출하는 언어는 쿠폰명을 입력해야 합니다.';
export const ISSUE_LOCKED_MSG = '발급된 코드가 있어 바꿀 수 없습니다.';
export const COUPON_FILE_MAX_COUNT = 10000;
export const COUPON_FILE_MAX_MSG = '한 번에 10,000건까지 올릴 수 있습니다.';
export const COUPON_TEMPLATE_FILE_NAME = '쿠폰번호_업로드_양식.xlsx';

export type CouponLangEntry = {
  couponName: string;
  detailDescription: string;
  useYn: YN;
};

export type CouponFormValues = {
  langs: Record<LangCd, CouponLangEntry>;
  partnerId: string | null;
  linkUrl: string;
  stday: string | null;
  fnsday: string | null;
  issueType: IssueType;
  commonCode: string;
  useYn: YN;
};

export type CouponUploadResult = {
  fileName: string;
  totalRead: number;
  uniqueCount: number;
  existingExcluded: number;
  remainingCodes: string[];
};

export type CouponLangFieldErrors = {
  couponName?: string;
};

export type CouponFormErrors = {
  langs?: Partial<Record<LangCd, CouponLangFieldErrors>>;
  partnerId?: string;
  linkUrl?: string;
  stday?: string;
  fnsday?: string;
  commonCode?: string;
  couponFile?: string;
};

export type CouponFocusTarget =
  | { type: 'langName'; lang: LangCd }
  | { type: 'partner' }
  | { type: 'linkUrl' }
  | { type: 'period'; which: 'start' | 'end' }
  | { type: 'commonCode' }
  | { type: 'couponFile' };

export type CouponValidationResult = {
  valid: boolean;
  errors: CouponFormErrors;
  firstErrorLang: LangCd | null;
  firstFocus: CouponFocusTarget | null;
};

function emptyToNull(text: string): string | null {
  const trimmed = text.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * PTN-04 폼 초기값 생성 (신규 기본: 국문 노출 Y·외국어 N, 발행방식 공통, 전체 사용여부 Y — D-14⑥·R-06)
 */
export function buildCouponInitialValues(
  coupon: VjDgtCoupon | null
): CouponFormValues {
  if (!coupon) {
    return {
      langs: {
        kr: { couponName: '', detailDescription: '', useYn: 'y' },
        en: { couponName: '', detailDescription: '', useYn: 'n' },
        jp: { couponName: '', detailDescription: '', useYn: 'n' },
        cn: { couponName: '', detailDescription: '', useYn: 'n' },
        zh: { couponName: '', detailDescription: '', useYn: 'n' },
      },
      partnerId: null,
      linkUrl: '',
      stday: null,
      fnsday: null,
      issueType: 'common',
      commonCode: '',
      useYn: 'y',
    };
  }

  return {
    langs: {
      kr: {
        couponName: coupon.COUPON_NAME_KR ?? '',
        detailDescription: coupon.DETAIL_DESCRIPTION_KR ?? '',
        useYn: coupon.USEYN_KR,
      },
      en: {
        couponName: coupon.COUPON_NAME_EN ?? '',
        detailDescription: coupon.DETAIL_DESCRIPTION_EN ?? '',
        useYn: coupon.USEYN_EN,
      },
      jp: {
        couponName: coupon.COUPON_NAME_JP ?? '',
        detailDescription: coupon.DETAIL_DESCRIPTION_JP ?? '',
        useYn: coupon.USEYN_JP,
      },
      cn: {
        couponName: coupon.COUPON_NAME_CN ?? '',
        detailDescription: coupon.DETAIL_DESCRIPTION_CN ?? '',
        useYn: coupon.USEYN_CN,
      },
      zh: {
        couponName: coupon.COUPON_NAME_ZH ?? '',
        detailDescription: coupon.DETAIL_DESCRIPTION_ZH ?? '',
        useYn: coupon.USEYN_ZH,
      },
    },
    partnerId: coupon.PARTNERID,
    linkUrl: coupon.LINK_URL ?? '',
    stday: coupon.STDAY,
    fnsday: coupon.FNSDAY,
    issueType: coupon.ISSUE_TYPE,
    commonCode: coupon.COMMON_CODE ?? '',
    useYn: coupon.USEYN,
  };
}

export function isSameCouponValues(
  a: CouponFormValues,
  b: CouponFormValues
): boolean {
  if (
    a.partnerId !== b.partnerId ||
    a.linkUrl !== b.linkUrl ||
    a.stday !== b.stday ||
    a.fnsday !== b.fnsday ||
    a.issueType !== b.issueType ||
    a.useYn !== b.useYn
  ) {
    return false;
  }

  if (a.issueType === 'common' && a.commonCode !== b.commonCode) {
    return false;
  }

  for (const lang of LANGS) {
    const la = a.langs[lang.code];
    const lb = b.langs[lang.code];
    if (
      la.couponName !== lb.couponName ||
      la.detailDescription !== lb.detailDescription ||
      la.useYn !== lb.useYn
    ) {
      return false;
    }
  }

  return true;
}

/**
 * [확정 D-14②] 이 쿠폰의 코드 중 issued·used가 1건이라도 있는지 여부
 */
export function hasIssuedOrUsedCodes(
  tables: Pick<DbTables, 'VJ_DGT_COUPON_CODE'>,
  couponId: string | null
): boolean {
  if (!couponId) return false;
  return tables.VJ_DGT_COUPON_CODE.some(
    (c) =>
      c.COUPONID === couponId &&
      (c.CODE_STATUS === 'issued' || c.CODE_STATUS === 'used')
  );
}

/**
 * [확정 D-18 Q-PTN-08] 이 쿠폰의 사용 중인 발행 대기(wait) 코드 건수
 */
export function countActiveWaitCodes(
  tables: Pick<DbTables, 'VJ_DGT_COUPON_CODE'>,
  couponId: string | null
): number {
  if (!couponId) return 0;
  return tables.VJ_DGT_COUPON_CODE.filter(
    (c) => c.COUPONID === couponId && c.USEYN === 'y' && c.CODE_STATUS === 'wait'
  ).length;
}

/**
 * [확정 D-30②] 이 쿠폰의 사용여부 Y 코드 건수(상태 무관, 신규는 0)
 */
export function countActiveCodes(
  tables: Pick<DbTables, 'VJ_DGT_COUPON_CODE'>,
  couponId: string | null
): number {
  if (!couponId) return 0;
  return tables.VJ_DGT_COUPON_CODE.filter(
    (c) => c.COUPONID === couponId && c.USEYN === 'y'
  ).length;
}

/**
 * 같은 쿠폰 안에 이미 등록된 쿠폰번호 집합 (U-06 준수를 위해 USEYN과 무관하게 전체 확인)
 */
export function existingCouponCodeSet(
  tables: Pick<DbTables, 'VJ_DGT_COUPON_CODE'>,
  couponId: string | null
): Set<string> {
  const set = new Set<string>();
  if (!couponId) return set;
  for (const row of tables.VJ_DGT_COUPON_CODE) {
    if (row.COUPONID === couponId) {
      set.add(row.COUPON_CODE);
    }
  }
  return set;
}

/**
 * PTN-04 쿠폰 등록·수정 검증 (기획서 6.8절, D-14⑤, D-15⑥, R-01·R-02·R-07)
 */
export function validateCouponForm(
  values: CouponFormValues,
  uploadResult: CouponUploadResult | null,
  existingActiveCodeCount = 0
): CouponValidationResult {
  const errors: CouponFormErrors = {};

  // 1. 다국어 (KO 필수, 노출 Y인 외국어 쿠폰명 필수 D-14⑤, 200 byte)
  const langErrors: Partial<Record<LangCd, CouponLangFieldErrors>> = {};
  for (const lang of LANGS) {
    const entry = values.langs[lang.code];
    const fieldErr: CouponLangFieldErrors = {};
    const trimmedName = entry.couponName.trim();

    if (lang.code === 'kr') {
      if (!trimmedName) {
        fieldErr.couponName = requiredMsg('쿠폰명', 'input');
      } else if (byteLength(entry.couponName) > 200) {
        fieldErr.couponName = `최대 200 byte(${bytesHint(200)})까지 입력할 수 있습니다.`;
      }
    } else {
      if (entry.useYn === 'y' && !trimmedName) {
        fieldErr.couponName = EXPOSED_LANG_COUPON_NAME_MSG;
      } else if (byteLength(entry.couponName) > 200) {
        fieldErr.couponName = `최대 200 byte(${bytesHint(200)})까지 입력할 수 있습니다.`;
      }
    }

    if (Object.keys(fieldErr).length > 0) {
      langErrors[lang.code] = fieldErr;
    }
  }

  if (Object.keys(langErrors).length > 0) {
    errors.langs = langErrors;
  }

  // 2. 대상 제휴처 (필수)
  if (!values.partnerId) {
    errors.partnerId = requiredMsg('대상 제휴처', 'select');
  }

  // 3. 혜택 상세 연결 URL (선택, http(s)://, 500 byte)
  const trimmedLink = values.linkUrl.trim();
  if (trimmedLink) {
    if (!isHttpUrl(trimmedLink)) {
      errors.linkUrl = LINK_FORMAT_MSG;
    } else if (byteLength(values.linkUrl) > 500) {
      errors.linkUrl = `최대 500 byte(${bytesHint(500)})까지 입력할 수 있습니다.`;
    }
  }

  // 4. 운영 유효기간 시작 / 종료 (필수, 시작 ≤ 종료)
  if (!values.stday) {
    errors.stday = requiredMsg('운영 유효기간 시작일', 'input');
  }
  if (!values.fnsday) {
    errors.fnsday = requiredMsg('운영 유효기간 종료일', 'input');
  }
  const periodReversed = isYmdRangeReversed(values.stday, values.fnsday);

  // 5. 발행방식별 필수·형식 검증
  if (values.issueType === 'common') {
    const trimmedCode = values.commonCode.trim();
    if (!trimmedCode) {
      errors.commonCode = requiredMsg('공통 발행 쿠폰 코드', 'input');
    } else if (!COMMON_CODE_REGEX.test(trimmedCode)) {
      errors.commonCode = COMMON_CODE_FORMAT_MSG;
    }
  } else {
    // [확정 D-30②] 개별 쿠폰은 저장 뒤 사용여부 Y 코드(기존 + 이번 업로드)가 1건 이상이어야 한다
    const uploadCount = uploadResult?.remainingCodes.length ?? 0;
    if (existingActiveCodeCount + uploadCount === 0) {
      errors.couponFile = requiredMsg('쿠폰번호 파일', 'file');
    }
  }

  const firstErrorLang =
    LANGS.map((l) => l.code).find((code) => Boolean(langErrors[code])) ?? null;

  // 화면 위→아래 순서로 첫 오류 위치 결정 (D-15⑥, R-07)
  let firstFocus: CouponFocusTarget | null = null;
  if (firstErrorLang) {
    firstFocus = { type: 'langName', lang: firstErrorLang };
  } else if (errors.partnerId) {
    firstFocus = { type: 'partner' };
  } else if (errors.linkUrl) {
    firstFocus = { type: 'linkUrl' };
  } else if (errors.stday || errors.fnsday || periodReversed) {
    firstFocus = {
      type: 'period',
      which: !errors.stday && errors.fnsday ? 'end' : 'start',
    };
  } else if (errors.commonCode) {
    firstFocus = { type: 'commonCode' };
  } else if (errors.couponFile) {
    firstFocus = { type: 'couponFile' };
  }

  const valid =
    firstErrorLang === null &&
    !errors.partnerId &&
    !errors.linkUrl &&
    !errors.stday &&
    !errors.fnsday &&
    !periodReversed &&
    !errors.commonCode &&
    !errors.couponFile;

  return {
    valid,
    errors,
    firstErrorLang,
    firstFocus,
  };
}

export type SaveCouponInput = {
  mode: 'create' | 'edit';
  couponId: string | null;
  values: CouponFormValues;
  uploadCodes?: readonly string[];
};

export type SaveCouponResult =
  | {
      ok: true;
      couponId: string;
      savedRow: VjDgtCoupon;
      normalizedValues: CouponFormValues;
      addedCodeCount: number;
      disabledWaitCount: number;
    }
  | {
      ok: false;
      message: string;
    };

/**
 * 쿠폰 저장 (신규 insert / 수정 update, F-07 제휴처 확인, D-14② 잠금 방어, Q-PTN-08 대기 코드 비활성화, U-06 코드 추가)
 */
export function saveCoupon(input: SaveCouponInput): SaveCouponResult {
  const db = useDb.getState();
  const { mode, couponId, values } = input;
  const uploadCodes = input.uploadCodes ?? [];

  // F-07: 대상 제휴처 존재 확인
  if (
    !values.partnerId ||
    !db.tables.VJ_DGT_PARTNERS.some((p) => p.PARTNERID === values.partnerId)
  ) {
    return { ok: false, message: '연결할 대상을 찾을 수 없습니다.' };
  }

  let existingCoupon: VjDgtCoupon | null = null;
  if (mode === 'edit') {
    existingCoupon = couponId
      ? db.tables.VJ_DGT_COUPON.find((c) => c.COUPONID === couponId) ?? null
      : null;
    if (!existingCoupon) {
      return { ok: false, message: '연결할 대상을 찾을 수 없습니다.' };
    }

    // D-14② 방어: 발급·사용 코드가 있으면 발행방식·공통 발행 쿠폰 코드 변경 거부
    if (hasIssuedOrUsedCodes(db.tables, existingCoupon.COUPONID)) {
      const nextCommon =
        values.issueType === 'common' ? values.commonCode.trim() : null;
      if (
        values.issueType !== existingCoupon.ISSUE_TYPE ||
        (existingCoupon.ISSUE_TYPE === 'common' &&
          nextCommon !== (existingCoupon.COMMON_CODE ?? null))
      ) {
        return { ok: false, message: ISSUE_LOCKED_MSG };
      }
    }
  }

  const trimmedKrName = values.langs.kr.couponName.trim();
  const savedCommonCode =
    values.issueType === 'common' ? values.commonCode.trim() : null;

  const payload = {
    COUPON_NAME_KR: trimmedKrName,
    COUPON_NAME_EN: emptyToNull(values.langs.en.couponName),
    COUPON_NAME_JP: emptyToNull(values.langs.jp.couponName),
    COUPON_NAME_CN: emptyToNull(values.langs.cn.couponName),
    COUPON_NAME_ZH: emptyToNull(values.langs.zh.couponName),
    DETAIL_DESCRIPTION_KR: emptyToNull(values.langs.kr.detailDescription),
    DETAIL_DESCRIPTION_EN: emptyToNull(values.langs.en.detailDescription),
    DETAIL_DESCRIPTION_JP: emptyToNull(values.langs.jp.detailDescription),
    DETAIL_DESCRIPTION_CN: emptyToNull(values.langs.cn.detailDescription),
    DETAIL_DESCRIPTION_ZH: emptyToNull(values.langs.zh.detailDescription),
    USEYN_KR: values.langs.kr.useYn,
    USEYN_EN: values.langs.en.useYn,
    USEYN_JP: values.langs.jp.useYn,
    USEYN_CN: values.langs.cn.useYn,
    USEYN_ZH: values.langs.zh.useYn,
    PARTNERID: values.partnerId,
    LINK_URL: emptyToNull(values.linkUrl),
    STDAY: values.stday as string,
    FNSDAY: values.fnsday as string,
    ISSUE_TYPE: values.issueType,
    COMMON_CODE: savedCommonCode,
    USEYN: values.useYn,
  };

  let savedId: string;
  let savedRow: VjDgtCoupon;

  if (mode === 'create') {
    savedId = db.nextId('CPN', 6);
    savedRow = db.insert('VJ_DGT_COUPON', {
      COUPONID: savedId,
      ...payload,
    });
  } else {
    const updated = db.update('VJ_DGT_COUPON', existingCoupon!.COUPONID, payload);
    if (!updated) {
      return { ok: false, message: '연결할 대상을 찾을 수 없습니다.' };
    }
    savedId = existingCoupon!.COUPONID;
    savedRow = updated;
  }

  const actor = useAuthStore.getState().session?.ADMIN_ID ?? 'system';
  const now = nowStr();

  // [확정 D-18 Q-PTN-08] 개별 → 공통 전환 시 남아 있던 활성 발행 대기 코드를 USEYN 'n' 처리
  let disabledWaitCount = 0;
  if (
    mode === 'edit' &&
    existingCoupon?.ISSUE_TYPE === 'individual' &&
    values.issueType === 'common'
  ) {
    const currentDb = useDb.getState();
    const nextCodes = currentDb.tables.VJ_DGT_COUPON_CODE.map((row) => {
      if (
        row.COUPONID === savedId &&
        row.USEYN === 'y' &&
        row.CODE_STATUS === 'wait'
      ) {
        disabledWaitCount += 1;
        return {
          ...row,
          USEYN: 'n' as YN,
          MODIFIER: actor,
          CHANGED: now,
        };
      }
      return row;
    });
    if (disabledWaitCount > 0) {
      currentDb.replaceRows('VJ_DGT_COUPON_CODE', nextCodes);
    }
  }

  // 개별 쿠폰이고 업로드된 남은 번호가 있으면 발행 대기(wait) 코드로 일괄 추가 (U-06 준수)
  let addedCodeCount = 0;
  if (values.issueType === 'individual' && uploadCodes.length > 0) {
    const currentDb = useDb.getState();
    const existingSet = existingCouponCodeSet(currentDb.tables, savedId);
    const dedupedNewCodes: string[] = [];

    for (const raw of uploadCodes) {
      const code = raw.trim();
      if (!code || existingSet.has(code)) continue;
      existingSet.add(code);
      dedupedNewCodes.push(code);
    }

    if (dedupedNewCodes.length > 0) {
      const startSeq = currentDb.meta.seq['CD'] ?? 0;
      const newRows: VjDgtCouponCode[] = dedupedNewCodes.map((codeStr, idx) => ({
        CODEID: `CD${String(startSeq + idx + 1).padStart(8, '0')}`,
        COUPONID: savedId,
        COUPON_CODE: codeStr,
        CODE_STATUS: 'wait',
        VJ_DGT_RGD_ID: null,
        ISSUED_DATE: null,
        USED_DATE: null,
        USER_NAME: null,
        USE_COUNT: 0,
        LAST_USED_AT: null,
        USEYN: 'y',
        OWNER: actor,
        CREATED: now,
        MODIFIER: actor,
        CHANGED: now,
      }));

      useDb.setState((state) => ({
        tables: {
          ...state.tables,
          VJ_DGT_COUPON_CODE: [...state.tables.VJ_DGT_COUPON_CODE, ...newRows],
        },
        meta: {
          ...state.meta,
          seq: {
            ...state.meta.seq,
            CD: startSeq + newRows.length,
          },
        },
      }));
      addedCodeCount = newRows.length;
    }
  }

  return {
    ok: true,
    couponId: savedId,
    savedRow,
    normalizedValues: buildCouponInitialValues(savedRow),
    addedCodeCount,
    disabledWaitCount,
  };
}
