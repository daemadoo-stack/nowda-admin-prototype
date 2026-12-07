import { byteLength, bytesHint } from '../../components/ByteLimitInput';
import { isYmdRangeReversed } from '../../components/YmdRangeInput';
import { useDb } from '../../data/db';
import {
  activeCodes,
  buildContentsMap,
  partnerDisplayName,
  partnerQrList,
  todayYmd,
} from '../../data/selectors';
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
/** 제휴처 신규 등록 유효기간 종료 기본값(현행 CMS와 동일, P-5·T40) */
export const PARTNER_DEFAULT_FNSDAY = '20991231';

/** 한국 시간(Asia/Seoul) 기준 오늘 날짜('YYYYMMDD') */
export function todayKstYmd(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const year = parts.find((p) => p.type === 'year')?.value ?? '';
    const month = parts.find((p) => p.type === 'month')?.value ?? '';
    const day = parts.find((p) => p.type === 'day')?.value ?? '';
    if (year.length === 4 && month.length === 2 && day.length === 2) {
      return `${year}${month}${day}`;
    }
  } catch {
    // Asia/Seoul 타임존을 지원하지 않는 환경 방어
  }
  return todayYmd();
}
export const TAG_ID_REGEX = /^[A-Za-z0-9_-]{1,100}$/;
export const QR_REQUIRED_MSG = 'TagID를 입력하세요.';
export const QR_FORMAT_MSG = 'TagID는 영문·숫자·-·_ 100자 이내입니다.';
export const QR_ALREADY_LINKED_MSG = '이미 연결된 TagID입니다.';
export const QR_BROKEN_LINK_WARN_MSG =
  '연결된 제휴처를 찾을 수 없는 TagID입니다. 이 제휴처로 다시 연결합니다.';

export function qrOtherPartnerMsg(displayName: string, otherPartnerId: string): string {
  return `다른 제휴처(${displayName}, ${otherPartnerId})에 연결된 TagID입니다. 그 제휴처에서 먼저 연결을 해제하세요.`;
}

export type QrLinkStatus =
  | 'linked'
  | 'pending_add'
  | 'pending_new'
  | 'pending_unlink';

export type QrLinkItem = {
  storeCode: string;
  storeType: string | null;
  status: QrLinkStatus;
};

export type QrAddEvaluationResult =
  | { kind: 'error'; message: string }
  | { kind: 'revert'; storeCode: string }
  | { kind: 'add'; item: QrLinkItem; warning?: string };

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
  rewardPointRaw: string;
  thumbnail: string | null;
  stday: string | null;
  fnsday: string | null;
  categories: string[];
  latitude: number | null;
  latitudeRaw: string;
  longitude: number | null;
  longitudeRaw: string;
  naverPlaceId: string;
  useYn: YN;
  locationAuthYn: YN;
  authRadius: number | null;
  authRadiusRaw: string;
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

/** 엄격한 0 이상 정수 파싱 (음수·소수·지수·문자 거부, CR-33·D-29①) */
export function parseStrictInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num)) return null;
  return num;
}

/** 엄격한 좌표 실수 파싱 (범위·소수 자릿수 검사, 지수·문자 거부, CR-33·D-29①) */
export function parseStrictCoord(
  raw: string,
  min: number,
  max: number,
  maxDecimals = 8
): number | null {
  const trimmed = raw.trim();
  const re = new RegExp(`^-?\\d+(?:\\.\\d{1,${maxDecimals}})?$`);
  if (!re.test(trimmed)) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return Object.is(num, -0) ? 0 : num;
}

/** 좌표 숫자를 지수 표기 없는 원문 문자열로 변환 */
export function coordToRaw(value: number | null): string {
  if (value == null) return '';
  const str = String(value);
  if (!/e/i.test(str)) return str;
  return value.toFixed(8).replace(/\.?0+$/, '');
}

export function buildPartnerInitialValues(
  partner: VjDgtPartner | null,
  tables: Pick<DbTables, 'NWD_CODE'>
): PartnerFormValues {
  if (!partner) {
    return {
      contentsId: null,
      rewardPoint: 200,
      rewardPointRaw: '200',
      thumbnail: null,
      stday: todayKstYmd(),
      fnsday: PARTNER_DEFAULT_FNSDAY,
      categories: [],
      latitude: null,
      latitudeRaw: '',
      longitude: null,
      longitudeRaw: '',
      naverPlaceId: '',
      useYn: 'y',
      locationAuthYn: 'y',
      authRadius: 1000,
      authRadiusRaw: '1000',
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
    rewardPointRaw: String(partner.REWARDPOINT),
    thumbnail: partner.THUMBNAIL,
    stday: partner.STDAY,
    fnsday: partner.FNSDAY,
    categories: sortSpotCategoryCodes(tables, parseCategoryCsv(partner.CATEGORY)),
    latitude: partner.LATITUDE,
    latitudeRaw: coordToRaw(partner.LATITUDE),
    longitude: partner.LONGITUDE,
    longitudeRaw: coordToRaw(partner.LONGITUDE),
    naverPlaceId: partner.NAVER_PLACE_ID ?? '',
    useYn: partner.USEYN,
    locationAuthYn: partner.LOCATION_AUTHYN,
    authRadius: partner.AUTH_RADIUS,
    authRadiusRaw: partner.AUTH_RADIUS == null ? '' : String(partner.AUTH_RADIUS),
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
    a.rewardPointRaw.trim() !== b.rewardPointRaw.trim() ||
    a.thumbnail !== b.thumbnail ||
    a.stday !== b.stday ||
    a.fnsday !== b.fnsday ||
    a.latitude !== b.latitude ||
    a.latitudeRaw.trim() !== b.latitudeRaw.trim() ||
    a.longitude !== b.longitude ||
    a.longitudeRaw.trim() !== b.longitudeRaw.trim() ||
    a.naverPlaceId !== b.naverPlaceId ||
    a.useYn !== b.useYn ||
    a.locationAuthYn !== b.locationAuthYn ||
    a.authRadius !== b.authRadius ||
    a.authRadiusRaw.trim() !== b.authRadiusRaw.trim() ||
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

  // ① 인증 시 부여 포인트 (필수, 0 이상 정수, CR-33·D-29①)
  const rewardPointTrimmed = values.rewardPointRaw.trim();
  if (!rewardPointTrimmed) {
    errors.rewardPoint = requiredMsg('인증 시 부여 포인트', 'input');
  } else {
    const parsedRewardPoint = parseStrictInt(rewardPointTrimmed);
    if (parsedRewardPoint == null || parsedRewardPoint < 0) {
      errors.rewardPoint = REWARD_POINT_FORMAT_MSG;
    }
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

  // ④ 위도 / 경도 (하나만 입력 금지, 범위·소수 8자리 이내, CR-33·D-29①)
  const latTrimmed = values.latitudeRaw.trim();
  const lngTrimmed = values.longitudeRaw.trim();
  const hasLat = latTrimmed.length > 0;
  const hasLng = lngTrimmed.length > 0;
  if (hasLat !== hasLng) {
    errors.coords = COORDS_PAIR_MSG;
  }
  if (hasLat && parseStrictCoord(latTrimmed, -90, 90, 8) == null) {
    errors.latitude = LATITUDE_FORMAT_MSG;
  }
  if (hasLng && parseStrictCoord(lngTrimmed, -180, 180, 8) == null) {
    errors.longitude = LONGITUDE_FORMAT_MSG;
  }

  // ④ 네이버 플레이스 ID (선택, 숫자만 최대 50자)
  const trimmedNaverId = values.naverPlaceId.trim();
  if (trimmedNaverId && !/^\d{1,50}$/.test(trimmedNaverId)) {
    errors.naverPlaceId = NAVER_PLACE_ID_FORMAT_MSG;
  }

  // ⑤ 위치 인증 반경(m) (위치 인증 적용 Y일 때만 검증: 필수, 1 이상 정수, CR-33·D-29①)
  if (values.locationAuthYn === 'y') {
    const authRadiusTrimmed = values.authRadiusRaw.trim();
    if (!authRadiusTrimmed) {
      errors.authRadius = AUTH_RADIUS_REQUIRED_MSG;
    } else {
      const parsedAuthRadius = parseStrictInt(authRadiusTrimmed);
      if (parsedAuthRadius == null || parsedAuthRadius < 1) {
        errors.authRadius = AUTH_RADIUS_FORMAT_MSG;
      }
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

/**
 * 제휴처에 연결된 QR 목록을 연결 순서(CHANGED 오름차순)의 폼 상태로 변환 (Q-PTN-04)
 */
export function buildPartnerQrItems(
  tables: Pick<DbTables, 'VJ_DGT_RGD_ID_STORE'>,
  partnerId: string | null
): QrLinkItem[] {
  if (!partnerId) return [];
  return partnerQrList(tables, partnerId).map((row) => ({
    storeCode: row.STORECODE,
    storeType: row.STORETYPE,
    status: 'linked',
  }));
}

/** 저장 전 반영 대기 중인 QR 변경(추가 예정·해제 예정)이 있는지 여부 */
export function hasPendingQrChanges(items: readonly QrLinkItem[]): boolean {
  return items.some((item) => item.status !== 'linked');
}

/**
 * [QR 연결 추가] 7단계 검사 (기획서 6.7절, ptn.html PTN-02, D-14④, Q-PTN-04)
 */
export function evaluateQrAdd(
  rawTagId: string,
  currentItems: readonly QrLinkItem[],
  currentPartnerId: string | null,
  tables: Pick<
    DbTables,
    'VJ_DGT_RGD_ID_STORE' | 'VJ_DGT_PARTNERS' | 'MOCK_VJ_CONTENTS'
  >
): QrAddEvaluationResult {
  const tagId = rawTagId.trim();

  // 1. 비었음
  if (!tagId) {
    return { kind: 'error', message: QR_REQUIRED_MSG };
  }

  // 2. 형식 검사 (^[A-Za-z0-9_-]{1,100}$)
  if (!TAG_ID_REGEX.test(tagId)) {
    return { kind: 'error', message: QR_FORMAT_MSG };
  }

  // 3. 화면 목록에 이미 있음
  const inList = currentItems.find((item) => item.storeCode === tagId);
  if (inList) {
    // 해제 예정이면 문구 없이 [되돌리기]와 같이 '연결됨'으로 되돌림 (Q-PTN-04)
    if (inList.status === 'pending_unlink') {
      return { kind: 'revert', storeCode: inList.storeCode };
    }
    return { kind: 'error', message: QR_ALREADY_LINKED_MSG };
  }

  // 4~7. QR 대장 조회
  const storeRow = tables.VJ_DGT_RGD_ID_STORE.find(
    (s) => s.STORECODE === tagId
  );

  // 7. QR 대장에 없음 → '추가 예정(신규 TagID)'
  if (!storeRow) {
    return {
      kind: 'add',
      item: {
        storeCode: tagId,
        storeType: null,
        status: 'pending_new',
      },
    };
  }

  // 6. QR 대장에 있고 PARTNERID 없음 → '추가 예정'
  if (storeRow.PARTNERID == null || storeRow.PARTNERID === '') {
    return {
      kind: 'add',
      item: {
        storeCode: storeRow.STORECODE,
        storeType: storeRow.STORETYPE,
        status: 'pending_add',
      },
    };
  }

  // 이미 이 제휴처에 연결된 행(방어 분기)
  if (currentPartnerId && storeRow.PARTNERID === currentPartnerId) {
    return { kind: 'error', message: QR_ALREADY_LINKED_MSG };
  }

  // 4. QR 대장에 있고 다른 제휴처이며 그 제휴처가 실제로 있음 → 거부
  const otherPartner = tables.VJ_DGT_PARTNERS.find(
    (p) => p.PARTNERID === storeRow.PARTNERID
  );
  if (otherPartner) {
    const contentsMap = buildContentsMap(tables.MOCK_VJ_CONTENTS);
    const displayName = partnerDisplayName(otherPartner, contentsMap);
    return {
      kind: 'error',
      message: qrOtherPartnerMsg(displayName, otherPartner.PARTNERID),
    };
  }

  // 5. QR 대장에 있고 PARTNERID가 있으나 그 제휴처가 테이블에 없음(끊어진 연결) → 경고 후 '추가 예정'
  return {
    kind: 'add',
    warning: QR_BROKEN_LINK_WARN_MSG,
    item: {
      storeCode: storeRow.STORECODE,
      storeType: storeRow.STORETYPE,
      status: 'pending_add',
    },
  };
}

/**
 * [확정 D-14①] 제휴처 사용 중지 경고 건수 계산:
 * - activeCouponCount: 이 제휴처를 PARTNERID로 가진 USEYN 'y' 쿠폰 수
 * - activeBadgeCount: TARGET_PARTNERIDS에 이 제휴처가 있는 USEYN 'y' 배지 수
 */
export function countActivePartnerDependencies(
  tables: Pick<DbTables, 'VJ_DGT_COUPON' | 'VJ_DGT_BADGE_POLICY'>,
  partnerId: string
): { activeCouponCount: number; activeBadgeCount: number } {
  const activeCouponCount = tables.VJ_DGT_COUPON.filter(
    (c) => c.USEYN === 'y' && c.PARTNERID === partnerId
  ).length;

  const activeBadgeCount = tables.VJ_DGT_BADGE_POLICY.filter(
    (b) => b.USEYN === 'y' && b.TARGET_PARTNERIDS.includes(partnerId)
  ).length;

  return { activeCouponCount, activeBadgeCount };
}

/**
 * QR 대장(VJ_DGT_RGD_ID_STORE) 변경 일괄 반영 (D-05, L-01, U-03, Q-PTN-05):
 * - PARTNERID를 넣기 전에 VJ_DGT_PARTNERS 존재 여부를 로직으로 확인(L-01)
 * - 추가(기존 행): PARTNERID만 갱신(STORENAME은 변경하지 않음, Q-PTN-05)
 * - 추가(신규 TagID): STORENAME = 국문 표시명, STORETYPE 'QR', PARTNERID, USEYN 'y'로 insert
 * - 해제: PARTNERID를 null로 갱신(행은 대장에 남김)
 */
export function applyPartnerQrChanges(
  partnerId: string,
  qrItems: readonly QrLinkItem[]
): { ok: true; savedQrItems: QrLinkItem[] } | { ok: false; message: string } {
  const freshTables = useDb.getState().tables;
  const savedPartner = freshTables.VJ_DGT_PARTNERS.find(
    (p) => p.PARTNERID === partnerId
  );
  if (!savedPartner) {
    return { ok: false, message: '연결할 대상을 찾을 수 없습니다.' };
  }

  const contentsMap = buildContentsMap(freshTables.MOCK_VJ_CONTENTS);
  const krDisplayName = partnerDisplayName(savedPartner, contentsMap);

  for (const item of qrItems) {
    if (item.status === 'linked') continue;

    const currentDb = useDb.getState();
    const existingRow = currentDb.tables.VJ_DGT_RGD_ID_STORE.find(
      (s) => s.STORECODE === item.storeCode
    );

    if (item.status === 'pending_unlink') {
      if (existingRow && existingRow.PARTNERID === partnerId) {
        currentDb.update('VJ_DGT_RGD_ID_STORE', item.storeCode, {
          PARTNERID: null,
        });
      }
      continue;
    }

    // pending_add 또는 pending_new
    if (existingRow) {
      // 기존 행은 PARTNERID만 갱신(STORENAME은 바꾸지 않음, Q-PTN-05)
      currentDb.update('VJ_DGT_RGD_ID_STORE', item.storeCode, {
        PARTNERID: partnerId,
      });
    } else {
      // 신규 TagID 행 생성 (U-03 준수)
      currentDb.insert('VJ_DGT_RGD_ID_STORE', {
        STORECODE: item.storeCode,
        STORENAME: krDisplayName,
        STORETYPE: 'QR',
        PARTNERID: partnerId,
        USEYN: 'y',
      });
    }
  }

  return {
    ok: true,
    savedQrItems: buildPartnerQrItems(useDb.getState().tables, partnerId),
  };
}

export type SavePartnerInput = {
  mode: 'create' | 'edit';
  partnerId: string | null;
  values: PartnerFormValues;
  qrItems?: readonly QrLinkItem[];
};

export type SavePartnerResult =
  | {
      ok: true;
      partnerId: string;
      savedRow: VjDgtPartner;
      normalizedValues: PartnerFormValues;
      savedQrItems: QrLinkItem[];
    }
  | {
      ok: false;
      message: string;
    };

/**
 * 제휴처 저장 (신규 insert / 수정 update, FK 정합성 F-13·F-16 및 QR 대장 L-01·U-03·D-14④ 반영).
 */
export function savePartner(input: SavePartnerInput): SavePartnerResult {
  const db = useDb.getState();
  const { mode, partnerId, values } = input;
  const qrItems = input.qrItems ?? [];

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

  // 수정 모드 대상 제휴처 존재 확인
  if (mode === 'edit') {
    if (
      !partnerId ||
      !db.tables.VJ_DGT_PARTNERS.some((p) => p.PARTNERID === partnerId)
    ) {
      return { ok: false, message: '연결할 대상을 찾을 수 없습니다.' };
    }
  }

  // QR 추가 예정 항목 사전 검증 (저장 직전 다른 제휴처 연결 충돌·형식·중복 방어, D-14④·U-03)
  const seenStoreCodes = new Set<string>();
  const contentsMap = buildContentsMap(db.tables.MOCK_VJ_CONTENTS);
  for (const item of qrItems) {
    if (seenStoreCodes.has(item.storeCode)) {
      return { ok: false, message: QR_ALREADY_LINKED_MSG };
    }
    seenStoreCodes.add(item.storeCode);

    if (item.status === 'pending_add' || item.status === 'pending_new') {
      if (!TAG_ID_REGEX.test(item.storeCode)) {
        return { ok: false, message: QR_FORMAT_MSG };
      }
      const storeRow = db.tables.VJ_DGT_RGD_ID_STORE.find(
        (s) => s.STORECODE === item.storeCode
      );
      if (
        storeRow &&
        storeRow.PARTNERID != null &&
        storeRow.PARTNERID !== '' &&
        storeRow.PARTNERID !== partnerId
      ) {
        const otherPartner = db.tables.VJ_DGT_PARTNERS.find(
          (p) => p.PARTNERID === storeRow.PARTNERID
        );
        if (otherPartner) {
          const displayName = partnerDisplayName(otherPartner, contentsMap);
          return {
            ok: false,
            message: qrOtherPartnerMsg(displayName, otherPartner.PARTNERID),
          };
        }
      }
    }
  }

  const parsedRewardPoint = parseStrictInt(values.rewardPointRaw);
  if (parsedRewardPoint == null || parsedRewardPoint < 0) {
    return { ok: false, message: REWARD_POINT_FORMAT_MSG };
  }

  const latTrimmed = values.latitudeRaw.trim();
  const lngTrimmed = values.longitudeRaw.trim();
  const parsedLatitude = latTrimmed
    ? parseStrictCoord(latTrimmed, -90, 90, 8)
    : null;
  const parsedLongitude = lngTrimmed
    ? parseStrictCoord(lngTrimmed, -180, 180, 8)
    : null;
  if (latTrimmed && parsedLatitude == null) {
    return { ok: false, message: LATITUDE_FORMAT_MSG };
  }
  if (lngTrimmed && parsedLongitude == null) {
    return { ok: false, message: LONGITUDE_FORMAT_MSG };
  }

  let savedAuthRadius: number | null = values.authRadius;
  if (values.locationAuthYn === 'y') {
    const parsedAuthRadius = parseStrictInt(values.authRadiusRaw);
    if (parsedAuthRadius == null || parsedAuthRadius < 1) {
      return { ok: false, message: AUTH_RADIUS_FORMAT_MSG };
    }
    savedAuthRadius = parsedAuthRadius;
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
    LATITUDE: parsedLatitude,
    LONGITUDE: parsedLongitude,
    NAVER_PLACE_ID: normalizedNaverId,
    STDAY: values.stday || null,
    FNSDAY: values.fnsday || null,
    REWARDPOINT: parsedRewardPoint,
    CATEGORY: sortedCategories.join(','),
    SUCCESS_IMAGE: values.successImage,
    LOCATION_AUTHYN: values.locationAuthYn,
    AUTH_RADIUS: savedAuthRadius,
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

  // 제휴처 저장 성공 후 QR 변경 일괄 반영 (L-01 제휴처 존재 확인 포함)
  const qrResult = applyPartnerQrChanges(savedId, qrItems);
  if (!qrResult.ok) {
    return qrResult;
  }

  const normalizedValues = buildPartnerInitialValues(
    savedRow,
    useDb.getState().tables
  );

  return {
    ok: true,
    partnerId: savedId,
    savedRow,
    normalizedValues,
    savedQrItems: qrResult.savedQrItems,
  };
}
