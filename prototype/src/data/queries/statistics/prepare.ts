import dayjs from 'dayjs';
import { formatStatNation } from '../../../lib/nations';
import { activeCodes, buildContentsMap, partnerDisplayName } from '../../selectors';
import type { VjDgtRgdId, VjDgtRgdIdVerificate } from '../../types';
import { OWNER_TYPE_LABELS } from './metrics';
import type {
  DateSpan,
  JoinRow,
  StatAgeGroup,
  StatBase,
  StatGender,
  StatOwnerFilterValue,
  StatPartnerInfo,
  StatSourceTables,
  UseRow,
} from './types';

const SPOT_CATEGORY_GROUP_ID = 'nowdaSpotCategory';

/** 쉼표 구분 스팟 분류 문자열을 코드 배열로 분해 (순수 함수) */
function parseSpotCategories(category: string | null | undefined): string[] {
  if (!category) return [];
  return category
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
}

/** 대소문자·공백을 무시한 제휴처명 비교용 정규화 (6.22.2 ①-9) */
export function normalizePartnerQuery(text: string): string {
  return text.replace(/\s+/g, '').toLowerCase();
}

/** 'YYYY-MM-DD'의 요일 인덱스(0 = 월요일 ~ 6 = 일요일) 계산 (UTC 기준, 시간대 무관) */
function isoDateToWeekdayMon0(isoDate: string): number {
  const y = Number(isoDate.slice(0, 4));
  const m = Number(isoDate.slice(5, 7));
  const d = Number(isoDate.slice(8, 10));
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) {
    return 0;
  }
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=일..6=토
  return (utcDay + 6) % 7; // 0=월..6=일
}

/** 'YYYY-MM-DD HH:mm:ss'에서 시각(0~23) 추출 */
function parseHourFromCreated(created: string): number {
  const h = Number(created.slice(11, 13));
  if (!Number.isInteger(h) || h < 0 || h > 23) return 0;
  return h;
}

/** S-09 성별 변환 */
function toStatGender(gender: VjDgtRgdId['GENDER'] | undefined): StatGender {
  if (gender === 'F') return '여성';
  if (gender === 'M') return '남성';
  if (gender === '*') return '탈퇴회원';
  return '미상';
}

/** S-10 가입 시 연령대 변환 */
function toStatAgeGroup(
  birthYearRaw: string | undefined,
  joinYearRaw: string | undefined
): StatAgeGroup {
  if (birthYearRaw === '*') return '탈퇴회원';
  if (!birthYearRaw || !joinYearRaw) return '미상';
  const trimmedBirth = birthYearRaw.trim();
  if (!/^\d{4}$/.test(trimmedBirth) || !/^\d{4}$/.test(joinYearRaw)) {
    return '미상';
  }
  const age = Number(joinYearRaw) - Number(trimmedBirth);
  if (!Number.isFinite(age)) return '미상';
  if (age <= 19) return '19세 이하';
  if (age <= 29) return '20대';
  if (age <= 39) return '30대';
  if (age <= 49) return '40대';
  if (age <= 59) return '50대';
  if (age <= 69) return '60대';
  return '70대 이상';
}

/** S-11 지역 변환 */
function toStatRegion(region: string | undefined): string {
  if (region === '*') return '탈퇴회원';
  const trimmed = region?.trim();
  return trimmed ? trimmed : '미상';
}

/** S-12 국적 코드 변환 (화면에 보일 때는 formatStatNation으로 '코드 (국가명)' 변환) */
function toStatNationCode(member: VjDgtRgdId | undefined): string {
  if (!member) return '미상';
  if (member.NATION === '*') return '탈퇴회원';
  if (member.FRGN_YN === 'Y') {
    const code = member.NATION?.trim().toUpperCase();
    return code || '미상';
  }
  return 'KR';
}

/**
 * S-16 인증 당시 누적 인증 횟수 계산:
 * 같은 회원의 정상(USEYN 'Y') 인증 이력(S-01에서 뺀 것 포함, 모든 제휴처·전체 기간) 중
 * CREATED가 그 인증보다 엄격히 앞선 건수 + 1 (같은 일시끼리는 서로 세지 않음).
 */
function buildCumCountByVerifId(
  normalVerifications: readonly VjDgtRgdIdVerificate[]
): Map<string, number> {
  const byMember = new Map<string, VjDgtRgdIdVerificate[]>();
  for (const v of normalVerifications) {
    if (!v.VJ_DGT_RGD_ID) continue;
    const list = byMember.get(v.VJ_DGT_RGD_ID);
    if (list) list.push(v);
    else byMember.set(v.VJ_DGT_RGD_ID, [v]);
  }

  const result = new Map<string, number>();
  for (const list of byMember.values()) {
    list.sort((a, b) => (a.CREATED < b.CREATED ? -1 : a.CREATED > b.CREATED ? 1 : 0));
    let earlierCount = 0;
    for (let i = 0; i < list.length; i++) {
      if (i > 0 && list[i].CREATED !== list[i - 1].CREATED) {
        earlierCount = i;
      }
      result.set(list[i].ID, earlierCount + 1);
    }
  }
  return result;
}

function updateSpan(span: DateSpan | null, date: string): DateSpan {
  if (!span) return { min: date, max: date };
  return {
    min: date < span.min ? date : span.min,
    max: date > span.max ? date : span.max,
  };
}

/**
 * 원천 테이블을 한 번 정리해 통계 집계용 기준 데이터(StatBase)를 만든다 (기획서 6.22.1 S-01~S-20).
 * - 저장소 테이블이 바뀔 때만 useMemo로 다시 호출한다.
 */
export function prepareStatBase(
  tables: StatSourceTables,
  todayOverride?: string
): StatBase {
  const today = todayOverride ?? dayjs().format('YYYY-MM-DD');
  const todayYmd = today.replace(/-/g, '');

  // 1) 스팟 분류 코드명 맵 및 활성 선택지 ('etc' 제외)
  const categoryNameMap = new Map<string, string>();
  for (const code of tables.NWD_CODE) {
    if (code.GROUP_ID === SPOT_CATEGORY_GROUP_ID) {
      categoryNameMap.set(code.CODE, code.CODE_NAME);
    }
  }
  const categoryOptions = activeCodes(tables, SPOT_CATEGORY_GROUP_ID)
    .filter((c) => c.CODE !== 'etc')
    .map((c) => ({ code: c.CODE, name: c.CODE_NAME }));

  // 2) 제휴처 정보 맵 구성 (표시명 · 스팟 분류 · 통계 속성 · S-18 노출 여부)
  const contentsMap = buildContentsMap(tables.MOCK_VJ_CONTENTS);
  const statPartnerMap = new Map(
    tables.NWD_STAT_PARTNER.map((r) => [r.PARTNERID, r])
  );

  const partnerMap = new Map<string, StatPartnerInfo>();
  const generalPartners: StatPartnerInfo[] = [];

  for (const p of tables.VJ_DGT_PARTNERS) {
    const rawCats = parseSpotCategories(p.CATEGORY);
    const categories: string[] = [];
    for (const c of rawCats) {
      if (c !== 'etc' && !categories.includes(c)) {
        categories.push(c);
      }
    }
    const categoryNames = categories.map((c) => categoryNameMap.get(c) ?? c);

    const stat = statPartnerMap.get(p.PARTNERID);
    const ownerType: StatOwnerFilterValue = stat?.OWNER_TYPE ?? 'none';
    const ownerLabel = OWNER_TYPE_LABELS[ownerType];
    const benefitAmt = stat?.BENEFIT_AMT ?? null;
    const spendAmt = stat?.SPEND_AMT ?? null;
    const expectedAmt = stat?.EXPECTED_AMT ?? null;
    const priceMissing =
      benefitAmt === null && spendAmt === null && expectedAmt === null;

    const name = partnerDisplayName(p, contentsMap);
    const isExposedToday =
      p.USEYN === 'y' &&
      p.USEYN_KR === 'y' &&
      (!p.STDAY || p.STDAY <= todayYmd) &&
      (!p.FNSDAY || p.FNSDAY >= todayYmd) &&
      categories.length > 0;

    const info: StatPartnerInfo = {
      partnerId: p.PARTNERID,
      name,
      normalizedName: normalizePartnerQuery(name),
      categories,
      categoryNames,
      ownerType,
      ownerLabel,
      benefitAmt,
      spendAmt,
      expectedAmt,
      priceMissing,
      useYn: p.USEYN,
      useYnKr: p.USEYN_KR,
      stday: p.STDAY,
      fnsday: p.FNSDAY,
      isExposedToday,
      lastUseDate: null,
    };

    partnerMap.set(p.PARTNERID, info);
    if (categories.length > 0) {
      generalPartners.push(info);
    }
  }

  generalPartners.sort((a, b) => {
    const cmp = a.name.localeCompare(b.name, 'ko');
    return cmp !== 0 ? cmp : a.partnerId.localeCompare(b.partnerId);
  });

  // 3) 회원(가입) 행 정리 (S-07~S-12) 및 회원 속성 조회 맵
  const joinRows: JoinRow[] = [];
  const memberAttrMap = new Map<string, JoinRow>();
  let joinRange: DateSpan | null = null;
  const yearSet = new Set<string>();
  const monthSet = new Set<string>();

  for (const m of tables.VJ_DGT_RGD_ID) {
    const date = m.CREATED.slice(0, 10);
    const year = m.CREATED.slice(0, 4);
    const month = m.CREATED.slice(0, 7);
    const nationCode = toStatNationCode(m);

    const joinRow: JoinRow = {
      memberId: m.ID,
      created: m.CREATED,
      date,
      year,
      month,
      frgnYn: m.FRGN_YN === 'Y' ? 'Y' : 'N',
      gender: toStatGender(m.GENDER),
      ageGroup: toStatAgeGroup(m.BIRTHYEAR, year),
      region: toStatRegion(m.REGION),
      nationCode,
      nationLabel: formatStatNation(nationCode),
      withdrawn: m.WITHDRAWN_AT !== null,
    };

    joinRows.push(joinRow);
    memberAttrMap.set(m.ID, joinRow);
    if (date.length === 10) {
      joinRange = updateSpan(joinRange, date);
      yearSet.add(year);
      monthSet.add(month);
    }
  }

  // 4) 정상 인증(USEYN 'Y') 추출 및 S-16 누적 인증 횟수 사전 계산
  const normalVerifications = tables.VJ_DGT_RGD_ID_VERIFICATE.filter(
    (v) => v.USEYN === 'Y'
  );
  const cumCountMap = buildCumCountByVerifId(normalVerifications);

  // QR 대장(STORECODE → PARTNERID)
  const storePartnerMap = new Map<string, string | null>(
    tables.VJ_DGT_RGD_ID_STORE.map((s) => [s.STORECODE, s.PARTNERID])
  );

  // 5) S-01 대상 인증 정리 및 제외 건수 집계
  const useRows: UseRow[] = [];
  const seenDedup = new Set<string>();
  let noPartner = 0;
  let etcPartner = 0;
  let duplicate = 0;
  let useRange: DateSpan | null = null;

  for (const v of normalVerifications) {
    // 제휴처 결정 순서: PARTNERID → STORECODE로 QR 대장의 PARTNERID
    const directPartnerId = v.PARTNERID?.trim() || null;
    const resolvedPartnerId =
      directPartnerId ||
      (v.STORECODE ? storePartnerMap.get(v.STORECODE)?.trim() || null : null);

    if (!resolvedPartnerId) {
      noPartner += 1;
      continue;
    }

    const partnerInfo = partnerMap.get(resolvedPartnerId);
    if (!partnerInfo) {
      noPartner += 1;
      continue;
    }

    // CATEGORY에 'etc'가 아닌 분류가 하나도 없으면 제외('기타 제휴처')
    if (partnerInfo.categories.length === 0) {
      etcPartner += 1;
      continue;
    }

    // 같은 회원 · 같은 제휴처 · 같은 CREATED(초까지) 중복은 1건
    const memberId = v.VJ_DGT_RGD_ID ?? '';
    const createdSec = v.CREATED.slice(0, 19);
    const dedupKey = `${memberId}|${resolvedPartnerId}|${createdSec}`;
    if (seenDedup.has(dedupKey)) {
      duplicate += 1;
      continue;
    }
    seenDedup.add(dedupKey);

    const date = v.CREATED.slice(0, 10);
    const year = v.CREATED.slice(0, 4);
    const month = v.CREATED.slice(0, 7);
    const memberAttr = memberId ? memberAttrMap.get(memberId) : undefined;

    if (!partnerInfo.lastUseDate || date > partnerInfo.lastUseDate) {
      partnerInfo.lastUseDate = date;
    }

    if (date.length === 10) {
      useRange = updateSpan(useRange, date);
      yearSet.add(year);
      monthSet.add(month);
    }

    useRows.push({
      id: v.ID,
      memberId,
      partnerId: partnerInfo.partnerId,
      partnerName: partnerInfo.name,
      normalizedPartnerName: partnerInfo.normalizedName,
      created: v.CREATED,
      date,
      year,
      month,
      weekday: isoDateToWeekdayMon0(date),
      hour: parseHourFromCreated(v.CREATED),
      ownerType: partnerInfo.ownerType,
      ownerLabel: partnerInfo.ownerLabel,
      categories: partnerInfo.categories,
      categoryNames: partnerInfo.categoryNames,
      benefitAmt: partnerInfo.benefitAmt ?? 0,
      spendAmt: partnerInfo.spendAmt ?? 0,
      expectedAmt: partnerInfo.expectedAmt ?? 0,
      priceMissing: partnerInfo.priceMissing,
      frgnYn: memberAttr?.frgnYn ?? 'N',
      gender: memberAttr?.gender ?? '미상',
      ageGroup: memberAttr?.ageGroup ?? '미상',
      region: memberAttr?.region ?? '미상',
      nationCode: memberAttr?.nationCode ?? '미상',
      nationLabel: memberAttr?.nationLabel ?? '미상',
      withdrawn: memberAttr?.withdrawn ?? false,
      cumCountAtUse: cumCountMap.get(v.ID) ?? 1,
    });
  }

  const availableYears = Array.from(yearSet).sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  const availableMonths = Array.from(monthSet).sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));

  return {
    useRows,
    joinRows,
    partners: generalPartners,
    partnerMap,
    categoryOptions,
    categoryNameMap,
    useRange,
    joinRange,
    availableYears,
    availableMonths,
    exclusions: {
      totalNormal: normalVerifications.length,
      included: useRows.length,
      noPartner,
      etcPartner,
      duplicate,
    },
    today,
  };
}
