import { byteLength, bytesHint } from '../../components/ByteLimitInput';
import { isYmdRangeReversed } from '../../components/YmdRangeInput';
import { useDb } from '../../data/db';
import { activeCodes } from '../../data/selectors';
import type {
  DbTables,
  LangCd,
  NwdCode,
  VjDgtPartner,
  YN,
} from '../../data/types';
import { isEditorEmpty } from '../../lib/html';
import { LANGS } from '../../lib/langs';
import { formatMsg, PERIOD_PAIR_MSG, requiredMsg } from '../../lib/messages';

export const SPOT_CATEGORY_GROUP_ID = 'nowdaSpotCategory';
export const EXPOSED_LANG_NAME_MSG =
  '노출하는 언어는 제휴처명이 필요합니다(연결 콘텐츠가 있으면 생략 가능).';
export const COORDS_PAIR_MSG = '위도와 경도를 함께 입력하세요.';
export const AUTH_RADIUS_REQUIRED_MSG = '위치 인증 반경(m)을 입력하세요.';
export const AUTH_RADIUS_FORMAT_MSG =
  '위치 인증 반경(m)은 1 이상 정수로 입력하세요.';
export const REWARD_POINT_FORMAT_MSG = formatMsg('인증 시 부여 포인트', '0 이상 정수');
export const LATITUDE_FORMAT_MSG = formatMsg(
  '위도',
  '-90~90 사이 숫자(소수 8자리 이내)'
);
export const LONGITUDE_FORMAT_MSG = formatMsg(
  '경도',
  '-180~180 사이 숫자(소수 8자리 이내)'
);
export const NAVER_PLACE_ID_FORMAT_MSG = formatMsg(
  '네이버 플레이스 ID',
  '숫자 50자 이내'
);

export type PartnerLangEntry = {
  useYn: YN;
  partnerName: string;
  summary: string;
  detailDescription: string;
  benefitStep1: string;
  benefitStep2: string;
};

export type PartnerFormValues = {
  contentsId: string | null;
  rewardPoint: number | null;
  thumbnail: string | null;
  stday: string | null;
  fnsday: string | null;
  categories: string[];
  latitude: number | null;
  longitude: number | null;
  naverPlaceId: string;
  useYn: YN;
  locationAuthYn: YN;
  authRadius: number | null;
  langs: Record<LangCd, PartnerLangEntry>;
  successImage: string | null;
};

export type PartnerLangFieldErrors = {
  partnerName?: string;
  summary?: string;
  benefitStep1?: string;
  benefitStep2?: string;
};

export type PartnerFormErrors = {
  rewardPoint?: string;
  thumbnail?: string;
  period?: string;
  categories?: string;
  latitude?: string;
  longitude?: string;
  coords?: string;
  naverPlaceId?: string;
  authRadius?: string;
  langs?: Partial<Record<LangCd, PartnerLangFieldErrors>>;
};

export type PartnerFocusTarget =
  | { type: 'rewardPoint' }
  | { type: 'thumbnail' }
  | { type: 'period' }
  | { type: 'categories' }
  | { type: 'latitude' }
  | { type: 'longitude' }
  | { type: 'naverPlaceId' }
  | { type: 'authRadius' }
  | {
      type: 'langField';
      lang: LangCd;
      field: 'partnerName' | 'summary' | 'benefitStep1' | 'benefitStep2';
    };

export type SpotCategoryDisplayItem = {
  code: string;
  codeName: string;
  inactive: boolean;
  label: string;
};

export type SpotCategoryOptionItem = {
  code: string;
  codeName: string;
  sortOrder: number;
  inactive: boolean;
  label: string;
};

/** 쉼표 구분 스팟 분류 CSV를 중복 없는 코드 배열로 파싱 */
export function parseCategoryCsv(csv: string | null | undefined): string[] {
  if (!csv) return [];
  const seen = new Set<string>();
  const list: string[] = [];
  for (const raw of csv.split(',')) {
    const token = raw.trim();
    if (!token || seen.has(token)) continue;
    seen.add(token);
    list.push(token);
  }
  return list;
}

/** 스팟 분류 코드 목록을 NWD_CODE(nowdaSpotCategory) SORT_ORDER → CODE 순으로 정렬 */
export function sortSpotCategoryCodes(
  tables: Pick<DbTables, 'NWD_CODE'>,
  codes: readonly string[]
): string[] {
  const codeMap = new Map<string, NwdCode>();
  for (const row of tables.NWD_CODE) {
    if (row.GROUP_ID === SPOT_CATEGORY_GROUP_ID) {
      codeMap.set(row.CODE, row);
    }
  }
  const uniq = Array.from(new Set(codes.map((c) => c.trim()).filter(Boolean)));
  uniq.sort((a, b) => {
    const ca = codeMap.get(a);
    const cb = codeMap.get(b);
    if (ca && cb) {
      if (ca.SORT_ORDER !== cb.SORT_ORDER) return ca.SORT_ORDER - cb.SORT_ORDER;
      return ca.CODE.localeCompare(cb.CODE);
    }
    if (ca) return -1;
    if (cb) return 1;
    return a.localeCompare(b);
  });
  return uniq;
}

/**
 * 목록·폼 태그 표시용 스팟 분류 해석 (Q-PTN-01):
 * - SORT_ORDER → CODE 순 정렬
 * - 사용 안 함이 된 분류(코드 또는 그룹 USEYN !== 'y')는 뒤에 '(사용 안 함)' 표시
 */
export function resolveSpotCategories(
  tables: Pick<DbTables, 'NWD_CODE_GROUP' | 'NWD_CODE'>,
  codesOrCsv: readonly string[] | string | null | undefined
): SpotCategoryDisplayItem[] {
  const rawCodes: readonly string[] =
    typeof codesOrCsv === 'string'
      ? parseCategoryCsv(codesOrCsv)
      : codesOrCsv ?? [];
  const sorted = sortSpotCategoryCodes(tables, rawCodes);

  const group = tables.NWD_CODE_GROUP.find(
    (g) => g.GROUP_ID === SPOT_CATEGORY_GROUP_ID
  );
  const groupInactive = !group || group.USEYN !== 'y';

  const codeMap = new Map<string, NwdCode>();
  for (const row of tables.NWD_CODE) {
    if (row.GROUP_ID === SPOT_CATEGORY_GROUP_ID) {
      codeMap.set(row.CODE, row);
    }
  }

  return sorted.map((code) => {
    const found = codeMap.get(code);
    const name = found ? found.CODE_NAME : code;
    const inactive = Boolean(found && (groupInactive || found.USEYN !== 'y'));
    return {
      code,
      codeName: name,
      inactive,
      label: inactive ? `${name}(사용 안 함)` : name,
    };
  });
}

/**
 * PTN-02-P01 태그표 팝업 선택지 생성 (Q-PTN-01):
 * - 사용 중인 스팟 분류 전체 + 현재 선택 목록에 남아 있는 사용 안 함 분류만 포함
 * - SORT_ORDER → CODE 순 정렬
 */
export function buildSpotCategoryModalOptions(
  tables: Pick<DbTables, 'NWD_CODE_GROUP' | 'NWD_CODE'>,
  selectedCodes: readonly string[]
): SpotCategoryOptionItem[] {
  const active = activeCodes(tables, SPOT_CATEGORY_GROUP_ID);
  const activeSet = new Set(active.map((c) => c.CODE));

  const items: SpotCategoryOptionItem[] = active.map((c) => ({
    code: c.CODE,
    codeName: c.CODE_NAME,
    sortOrder: c.SORT_ORDER,
    inactive: false,
    label: c.CODE_NAME,
  }));

  const codeMap = new Map<string, NwdCode>();
  for (const row of tables.NWD_CODE) {
    if (row.GROUP_ID === SPOT_CATEGORY_GROUP_ID) {
      codeMap.set(row.CODE, row);
    }
  }

  const seenSelected = new Set<string>();
  for (const code of selectedCodes) {
    if (activeSet.has(code) || seenSelected.has(code)) continue;
    seenSelected.add(code);
    const found = codeMap.get(code);
    const name = found ? found.CODE_NAME : code;
    items.push({
      code,
      codeName: name,
      sortOrder: found ? found.SORT_ORDER : Number.MAX_SAFE_INTEGER,
      inactive: true,
      label: `${name}(사용 안 함)`,
    });
  }

  items.sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.code.localeCompare(b.code);
  });

  return items;
}

function normalizeHtmlForCompare(html: string): string {
  return isEditorEmpty(html) ? '' : html;
}

/** 소수 자릿수 8자리 이내 여부 확인 (Q-PTN-03) */
export function hasAtMostDecimals(value: number, maxDecimals: number): boolean {
  if (!Number.isFinite(value)) return false;
  const fixed = value.toString();
  if (/e/i.test(fixed)) {
    const scaled = value * 10 ** maxDecimals;
    return Math.abs(scaled - Math.round(scaled)) < 1e-6;
  }
  const dotIdx = fixed.indexOf('.');
  if (dotIdx === -1) return true;
  return fixed.length - dotIdx - 1 <= maxDecimals;
}

export function buildPartnerInitialValues(
  partner: VjDgtPartner | null,
  tables: Pick<DbTables, 'NWD_CODE'>
): PartnerFormValues {
  if (!partner) {
    return {
      contentsId: null,
      rewardPoint: 200,
      thumbnail: null,
      stday: null,
      fnsday: null,
      categories: [],
      latitude: null,
      longitude: null,
      naverPlaceId: '',
      useYn: 'y',
      locationAuthYn: 'y',
      authRadius: 1000,
      langs: {
        kr: {
          useYn: 'y',
          partnerName: '',
          summary: '',
          detailDescription: '',
          benefitStep1: '',
          benefitStep2: '',
        },
        en: {
          useYn: 'n',
          partnerName: '',
          summary: '',
          detailDescription: '',
          benefitStep1: '',
          benefitStep2: '',
        },
        jp: {
          useYn: 'n',
          partnerName: '',
          summary: '',
          detailDescription: '',
          benefitStep1: '',
          benefitStep2: '',
        },
        cn: {
          useYn: 'n',
          partnerName: '',
          summary: '',
          detailDescription: '',
          benefitStep1: '',
          benefitStep2: '',
        },
        zh: {
          useYn: 'n',
          partnerName: '',
          summary: '',
          detailDescription: '',
          benefitStep1: '',
          benefitStep2: '',
        },
      },
      successImage: null,
    };
  }

  return {
    contentsId: partner.CONTENTSID,
    rewardPoint: partner.REWARDPOINT,
    thumbnail: partner.THUMBNAIL,
    stday: partner.STDAY,
    fnsday: partner.FNSDAY,
    categories: sortSpotCategoryCodes(tables, parseCategoryCsv(partner.CATEGORY)),
    latitude: partner.LATITUDE,
    longitude: partner.LONGITUDE,
    naverPlaceId: partner.NAVER_PLACE_ID ?? '',
    useYn: partner.USEYN,
    locationAuthYn: partner.LOCATION_AUTHYN,
    authRadius: partner.AUTH_RADIUS,
    langs: {
      kr: {
        useYn: partner.USEYN_KR,
        partnerName: partner.PARTNERNAME_KR ?? '',
        summary: partner.SUMMARY_KR ?? '',
        detailDescription: partner.DETAIL_DESCRIPTION_KR ?? '',
        benefitStep1: partner.BENEFIT_STEP1_KR ?? '',
        benefitStep2: partner.BENEFIT_STEP2_KR ?? '',
      },
      en: {
        useYn: partner.USEYN_EN,
        partnerName: partner.PARTNERNAME_EN ?? '',
        summary: partner.SUMMARY_EN ?? '',
        detailDescription: partner.DETAIL_DESCRIPTION_EN ?? '',
        benefitStep1: partner.BENEFIT_STEP1_EN ?? '',
        benefitStep2: partner.BENEFIT_STEP2_EN ?? '',
      },
      jp: {
        useYn: partner.USEYN_JP,
        partnerName: partner.PARTNERNAME_JP ?? '',
        summary: partner.SUMMARY_JP ?? '',
        detailDescription: partner.DETAIL_DESCRIPTION_JP ?? '',
        benefitStep1: partner.BENEFIT_STEP1_JP ?? '',
        benefitStep2: partner.BENEFIT_STEP2_JP ?? '',
      },
      cn: {
        useYn: partner.USEYN_CN,
        partnerName: partner.PARTNERNAME_CN ?? '',
        summary: partner.SUMMARY_CN ?? '',
        detailDescription: partner.DETAIL_DESCRIPTION_CN ?? '',
        benefitStep1: partner.BENEFIT_STEP1_CN ?? '',
        benefitStep2: partner.BENEFIT_STEP2_CN ?? '',
      },
      zh: {
        useYn: partner.USEYN_ZH,
        partnerName: partner.PARTNERNAME_ZH ?? '',
        summary: partner.SUMMARY_ZH ?? '',
        detailDescription: partner.DETAIL_DESCRIPTION_ZH ?? '',
        benefitStep1: partner.BENEFIT_STEP1_ZH ?? '',
        benefitStep2: partner.BENEFIT_STEP2_ZH ?? '',
      },
    },
    successImage: partner.SUCCESS_IMAGE,
  };
}

export function isSamePartnerValues(
  a: PartnerFormValues,
  b: PartnerFormValues
): boolean {
  if (
    a.contentsId !== b.contentsId ||
    a.rewardPoint !== b.rewardPoint ||
    a.thumbnail !== b.thumbnail ||
    a.stday !== b.stday ||
    a.fnsday !== b.fnsday ||
    a.latitude !== b.latitude ||
    a.longitude !== b.longitude ||
    a.naverPlaceId !== b.naverPlaceId ||
    a.useYn !== b.useYn ||
    a.locationAuthYn !== b.locationAuthYn ||
    a.authRadius !== b.authRadius ||
    a.successImage !== b.successImage
  ) {
    return false;
  }

  if (a.categories.length !== b.categories.length) return false;
  for (let i = 0; i < a.categories.length; i++) {
    if (a.categories[i] !== b.categories[i]) return false;
  }

  for (const lang of LANGS) {
    const la = a.langs[lang.code];
    const lb = b.langs[lang.code];
    if (
      la.useYn !== lb.useYn ||
      la.partnerName !== lb.partnerName ||
      la.summary !== lb.summary ||
      normalizeHtmlForCompare(la.detailDescription) !==
        normalizeHtmlForCompare(lb.detailDescription) ||
      la.benefitStep1 !== lb.benefitStep1 ||
      la.benefitStep2 !== lb.benefitStep2
    ) {
      return false;
    }
  }

  return true;
}

export type PartnerValidationResult = {
  valid: boolean;
  errors: PartnerFormErrors;
  firstErrorLang: LangCd | null;
  firstFocus: PartnerFocusTarget | null;
};

/**
 * PTN-02 폼 검증 (기획서 6.7절, D-07①, D-14⑤, D-15⑥, R-01·R-07·R-08, Q-PTN-03)
 */
export function validatePartnerForm(
  values: PartnerFormValues
): PartnerValidationResult {
  const errors: PartnerFormErrors = {};
  const hasContent = Boolean(values.contentsId);

  // ① 인증 시 부여 포인트 (필수, 0 이상 정수)
  if (values.rewardPoint == null) {
    errors.rewardPoint = requiredMsg('인증 시 부여 포인트', 'input');
  } else if (
    !Number.isInteger(values.rewardPoint) ||
    values.rewardPoint < 0
  ) {
    errors.rewardPoint = REWARD_POINT_FORMAT_MSG;
  }

  // ① 대표 썸네일 (연결 콘텐츠가 없으면 필수)
  if (!hasContent && !values.thumbnail) {
    errors.thumbnail = requiredMsg('대표 썸네일', 'file');
  }

  // ① 유효기간 시작 / 종료 (선택, 한쪽만 입력 금지 R-08, 역전 금지)
  const periodHalf = Boolean(values.stday) !== Boolean(values.fnsday);
  const periodReversed = isYmdRangeReversed(values.stday, values.fnsday);
  if (periodHalf) {
    errors.period = PERIOD_PAIR_MSG;
  }

  // ② 스팟 분류 (1개 이상 필수 D-07①)
  if (values.categories.length === 0) {
    errors.categories = requiredMsg('태그', 'select');
  }

  // ④ 위도 / 경도 (하나만 입력 금지, 범위·소수 8자리 이내)
  const hasLat = values.latitude != null;
  const hasLng = values.longitude != null;
  if (hasLat !== hasLng) {
    errors.coords = COORDS_PAIR_MSG;
  }
  if (
    hasLat &&
    (values.latitude! < -90 ||
      values.latitude! > 90 ||
      !hasAtMostDecimals(values.latitude!, 8))
  ) {
    errors.latitude = LATITUDE_FORMAT_MSG;
  }
  if (
    hasLng &&
    (values.longitude! < -180 ||
      values.longitude! > 180 ||
      !hasAtMostDecimals(values.longitude!, 8))
  ) {
    errors.longitude = LONGITUDE_FORMAT_MSG;
  }

  // ④ 네이버 플레이스 ID (선택, 숫자만 최대 50자)
  const trimmedNaverId = values.naverPlaceId.trim();
  if (trimmedNaverId && !/^\d{1,50}$/.test(trimmedNaverId)) {
    errors.naverPlaceId = NAVER_PLACE_ID_FORMAT_MSG;
  }

  // ⑤ 위치 인증 반경(m) (위치 인증 적용 Y일 때만 검증: 필수, 1 이상 정수)
  if (values.locationAuthYn === 'y') {
    if (values.authRadius == null) {
      errors.authRadius = AUTH_RADIUS_REQUIRED_MSG;
    } else if (
      !Number.isInteger(values.authRadius) ||
      values.authRadius < 1
    ) {
      errors.authRadius = AUTH_RADIUS_FORMAT_MSG;
    }
  }

  // ⑥ 다국어 (5개 언어)
  const langErrors: Partial<Record<LangCd, PartnerLangFieldErrors>> = {};
  for (const lang of LANGS) {
    const entry = values.langs[lang.code];
    const fieldErr: PartnerLangFieldErrors = {};
    const trimmedName = entry.partnerName.trim();

    if (lang.code === 'kr') {
      if (!hasContent && !trimmedName) {
        fieldErr.partnerName = requiredMsg('제휴처명', 'input');
      } else if (byteLength(entry.partnerName) > 200) {
        fieldErr.partnerName = `최대 200 byte(${bytesHint(200)})까지 입력할 수 있습니다.`;
      }
    } else {
      if (entry.useYn === 'y' && !hasContent && !trimmedName) {
        fieldErr.partnerName = EXPOSED_LANG_NAME_MSG;
      } else if (byteLength(entry.partnerName) > 200) {
        fieldErr.partnerName = `최대 200 byte(${bytesHint(200)})까지 입력할 수 있습니다.`;
      }
    }

    if (byteLength(entry.summary) > 300) {
      fieldErr.summary = `최대 300 byte(${bytesHint(300)})까지 입력할 수 있습니다.`;
    }
    if (byteLength(entry.benefitStep1) > 500) {
      fieldErr.benefitStep1 = `최대 500 byte(${bytesHint(500)})까지 입력할 수 있습니다.`;
    }
    if (byteLength(entry.benefitStep2) > 500) {
      fieldErr.benefitStep2 = `최대 500 byte(${bytesHint(500)})까지 입력할 수 있습니다.`;
    }

    if (Object.keys(fieldErr).length > 0) {
      langErrors[lang.code] = fieldErr;
    }
  }

  if (Object.keys(langErrors).length > 0) {
    errors.langs = langErrors;
  }

  const firstErrorLang =
    LANGS.map((l) => l.code).find((code) => Boolean(langErrors[code])) ?? null;

  // 화면 순서대로 첫 오류 결정 (D-15⑥)
  let firstFocus: PartnerFocusTarget | null = null;
  if (errors.rewardPoint) {
    firstFocus = { type: 'rewardPoint' };
  } else if (errors.thumbnail) {
    firstFocus = { type: 'thumbnail' };
  } else if (errors.period || periodReversed) {
    firstFocus = { type: 'period' };
  } else if (errors.categories) {
    firstFocus = { type: 'categories' };
  } else if (errors.latitude || (errors.coords && !hasLat)) {
    firstFocus = { type: 'latitude' };
  } else if (errors.longitude || (errors.coords && !hasLng)) {
    firstFocus = { type: 'longitude' };
  } else if (errors.naverPlaceId) {
    firstFocus = { type: 'naverPlaceId' };
  } else if (errors.authRadius) {
    firstFocus = { type: 'authRadius' };
  } else if (firstErrorLang) {
    const le = langErrors[firstErrorLang]!;
    const field = le.partnerName
      ? 'partnerName'
      : le.summary
        ? 'summary'
        : le.benefitStep1
          ? 'benefitStep1'
          : 'benefitStep2';
    firstFocus = { type: 'langField', lang: firstErrorLang, field };
  }

  const valid =
    !errors.rewardPoint &&
    !errors.thumbnail &&
    !errors.period &&
    !periodReversed &&
    !errors.categories &&
    !errors.latitude &&
    !errors.longitude &&
    !errors.coords &&
    !errors.naverPlaceId &&
    !errors.authRadius &&
    firstErrorLang === null;

  return {
    valid,
    errors,
    firstErrorLang,
    firstFocus,
  };
}

function emptyToNull(text: string): string | null {
  const trimmed = text.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function editorHtmlToNull(html: string): string | null {
  return isEditorEmpty(html) ? null : html;
}

export type SavePartnerInput = {
  mode: 'create' | 'edit';
  partnerId: string | null;
  values: PartnerFormValues;
};

export type SavePartnerResult =
  | {
      ok: true;
      partnerId: string;
      savedRow: VjDgtPartner;
      normalizedValues: PartnerFormValues;
    }
  | {
      ok: false;
      message: string;
    };

/**
 * 제휴처 저장 (신규 insert / 수정 update, FK 정합성 F-13·F-16 확인).
 * T11에서 QR 연결 일괄 반영·사용 중지 경고 계산을 이 파일에 덧붙인다.
 */
export function savePartner(input: SavePartnerInput): SavePartnerResult {
  const db = useDb.getState();
  const { mode, partnerId, values } = input;

  // F-16 확인: 연결 콘텐츠 존재 여부
  if (values.contentsId != null) {
    const contentExists = db.tables.MOCK_VJ_CONTENTS.some(
      (c) => c.CONTENTSID === values.contentsId
    );
    if (!contentExists) {
      return { ok: false, message: '연결할 대상을 찾을 수 없습니다.' };
    }
  }

  // F-13 확인: 선택한 스팟 분류 코드가 NWD_CODE(nowdaSpotCategory)에 모두 존재하는지 확인
  const sortedCategories = sortSpotCategoryCodes(db.tables, values.categories);
  const validCodeSet = new Set(
    db.tables.NWD_CODE.filter((c) => c.GROUP_ID === SPOT_CATEGORY_GROUP_ID).map(
      (c) => c.CODE
    )
  );
  if (
    sortedCategories.length === 0 ||
    sortedCategories.some((code) => !validCodeSet.has(code))
  ) {
    return { ok: false, message: '연결할 대상을 찾을 수 없습니다.' };
  }

  const normalizedNaverId = emptyToNull(values.naverPlaceId);

  const krName = emptyToNull(values.langs.kr.partnerName);
  const enName = emptyToNull(values.langs.en.partnerName);
  const jpName = emptyToNull(values.langs.jp.partnerName);
  const cnName = emptyToNull(values.langs.cn.partnerName);
  const zhName = emptyToNull(values.langs.zh.partnerName);

  const krSummary = emptyToNull(values.langs.kr.summary);
  const enSummary = emptyToNull(values.langs.en.summary);
  const jpSummary = emptyToNull(values.langs.jp.summary);
  const cnSummary = emptyToNull(values.langs.cn.summary);
  const zhSummary = emptyToNull(values.langs.zh.summary);

  const krDetail = editorHtmlToNull(values.langs.kr.detailDescription);
  const enDetail = editorHtmlToNull(values.langs.en.detailDescription);
  const jpDetail = editorHtmlToNull(values.langs.jp.detailDescription);
  const cnDetail = editorHtmlToNull(values.langs.cn.detailDescription);
  const zhDetail = editorHtmlToNull(values.langs.zh.detailDescription);

  const krBenefit1 = emptyToNull(values.langs.kr.benefitStep1);
  const enBenefit1 = emptyToNull(values.langs.en.benefitStep1);
  const jpBenefit1 = emptyToNull(values.langs.jp.benefitStep1);
  const cnBenefit1 = emptyToNull(values.langs.cn.benefitStep1);
  const zhBenefit1 = emptyToNull(values.langs.zh.benefitStep1);

  const krBenefit2 = emptyToNull(values.langs.kr.benefitStep2);
  const enBenefit2 = emptyToNull(values.langs.en.benefitStep2);
  const jpBenefit2 = emptyToNull(values.langs.jp.benefitStep2);
  const cnBenefit2 = emptyToNull(values.langs.cn.benefitStep2);
  const zhBenefit2 = emptyToNull(values.langs.zh.benefitStep2);

  const payload = {
    CONTENTSID: values.contentsId,
    THUMBNAIL: values.thumbnail,
    LATITUDE: values.latitude,
    LONGITUDE: values.longitude,
    NAVER_PLACE_ID: normalizedNaverId,
    STDAY: values.stday || null,
    FNSDAY: values.fnsday || null,
    REWARDPOINT: values.rewardPoint as number,
    CATEGORY: sortedCategories.join(','),
    SUCCESS_IMAGE: values.successImage,
    LOCATION_AUTHYN: values.locationAuthYn,
    AUTH_RADIUS: values.authRadius,
    USEYN: values.useYn,
    PARTNERNAME_KR: krName,
    PARTNERNAME_EN: enName,
    PARTNERNAME_JP: jpName,
    PARTNERNAME_CN: cnName,
    PARTNERNAME_ZH: zhName,
    SUMMARY_KR: krSummary,
    SUMMARY_EN: enSummary,
    SUMMARY_JP: jpSummary,
    SUMMARY_CN: cnSummary,
    SUMMARY_ZH: zhSummary,
    DETAIL_DESCRIPTION_KR: krDetail,
    DETAIL_DESCRIPTION_EN: enDetail,
    DETAIL_DESCRIPTION_JP: jpDetail,
    DETAIL_DESCRIPTION_CN: cnDetail,
    DETAIL_DESCRIPTION_ZH: zhDetail,
    BENEFIT_STEP1_KR: krBenefit1,
    BENEFIT_STEP1_EN: enBenefit1,
    BENEFIT_STEP1_JP: jpBenefit1,
    BENEFIT_STEP1_CN: cnBenefit1,
    BENEFIT_STEP1_ZH: zhBenefit1,
    BENEFIT_STEP2_KR: krBenefit2,
    BENEFIT_STEP2_EN: enBenefit2,
    BENEFIT_STEP2_JP: jpBenefit2,
    BENEFIT_STEP2_CN: cnBenefit2,
    BENEFIT_STEP2_ZH: zhBenefit2,
    USEYN_KR: values.langs.kr.useYn,
    USEYN_EN: values.langs.en.useYn,
    USEYN_JP: values.langs.jp.useYn,
    USEYN_CN: values.langs.cn.useYn,
    USEYN_ZH: values.langs.zh.useYn,
  };

  let savedRow: VjDgtPartner;
  let savedId: string;

  if (mode === 'create') {
    savedId = db.nextId('PTN', 6);
    savedRow = db.insert('VJ_DGT_PARTNERS', {
      PARTNERID: savedId,
      ...payload,
    });
  } else {
    if (!partnerId) {
      return { ok: false, message: '연결할 대상을 찾을 수 없습니다.' };
    }
    const updated = db.update('VJ_DGT_PARTNERS', partnerId, payload);
    if (!updated) {
      return { ok: false, message: '연결할 대상을 찾을 수 없습니다.' };
    }
    savedId = partnerId;
    savedRow = updated;
  }

  const normalizedValues = buildPartnerInitialValues(savedRow, useDb.getState().tables);

  return {
    ok: true,
    partnerId: savedId,
    savedRow,
    normalizedValues,
  };
}
