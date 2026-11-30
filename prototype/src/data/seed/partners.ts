import type dayjs from 'dayjs';
import type { MockVjContent, VjDgtPartner, VjDgtRgdIdStore, YN } from '../types';
import { makeVirtualSpotName, SPOT_SUFFIXES } from './names';
import {
  addMinutes,
  chance,
  dayEndOffset,
  dtAtOffset,
  float,
  int,
  pick,
  sampleN,
  type SeedSeq,
  ymdOffset,
} from './random';

const GENERAL_CATS = ['tour', 'activity', 'food', 'shopping'] as const;
type GeneralCat = (typeof GENERAL_CATS)[number];

/** 기획서 7.6절 기타 제휴처 10곳 고정 명칭 */
const ETC_PARTNER_SPECS: Array<{ name: string; point: number; useYn: YN }> = [
  { name: '나우다 포인트 2000점', point: 2000, useYn: 'y' },
  { name: '나우다 포인트 1000점', point: 1000, useYn: 'y' },
  { name: '공항 홍보 QR', point: 200, useYn: 'y' },
  { name: '항만 홍보 QR', point: 200, useYn: 'y' },
  { name: '나우다 이동부스', point: 200, useYn: 'y' },
  { name: '관광안내소 홍보 QR', point: 200, useYn: 'y' },
  { name: '축제 현장 QR', point: 200, useYn: 'y' },
  { name: '버스정류장 홍보 QR', point: 200, useYn: 'y' },
  { name: '렌터카 하우스 홍보 QR', point: 200, useYn: 'y' },
  { name: '시험용 QR', point: 200, useYn: 'n' },
];

function mapContentTypeToCat(contentType: MockVjContent['CONTENTS_TYPE']): GeneralCat {
  switch (contentType) {
    case '음식점':
    case '카페':
      return 'food';
    case '쇼핑':
      return 'shopping';
    case '관광지':
    case '숙박':
    case '테마여행':
    default:
      return 'tour';
  }
}

function sortCategories(cats: GeneralCat[]): string {
  const uniq = Array.from(new Set(cats));
  uniq.sort((a, b) => GENERAL_CATS.indexOf(a) - GENERAL_CATS.indexOf(b));
  return uniq.join(',');
}

function makeDetailHtml(name: string, catLabel: string): string {
  return `<p>${name}은(는) 제주 디지털 관광증 나우다 인증이 가능한 ${catLabel} 제휴처입니다.</p><p>운영시간: 매일 09:30 ~ 18:30 (현장 사정에 따라 변동될 수 있습니다.)</p><p>방문 시 현장 QR 코드를 스캔하면 인증 및 포인트 적립 혜택을 받으실 수 있습니다.</p>`;
}

function makeForeignDetailHtml(tag: string, name: string, catLabel: string): string {
  return `<p>[${tag}] ${name}은(는) 제주 디지털 관광증 나우다 인증이 가능한 ${catLabel} 제휴처입니다.</p><p>[${tag}] 운영시간: 매일 09:30 ~ 18:30</p><p>[${tag}] 현장 QR 코드를 스캔해 혜택을 이용해 보세요.</p>`;
}

const CAT_LABEL: Record<GeneralCat | 'etc', string> = {
  tour: '관광지',
  activity: '체험·레포츠',
  food: '식음료',
  shopping: '쇼핑·소품샵',
  etc: '기타',
};

export function buildPartnersAndStoresSeed(
  rng: () => number,
  d0: dayjs.Dayjs,
  seq: SeedSeq,
  contents: MockVjContent[]
): {
  VJ_DGT_PARTNERS: VjDgtPartner[];
  VJ_DGT_RGD_ID_STORE: VjDgtRgdIdStore[];
} {
  const usedNames = new Set<string>(contents.map((c) => c.TITLE_KR));
  const contentsById = new Map<string, MockVjContent>(contents.map((c) => [c.CONTENTSID, c]));

  // 일반 110건 생성
  const generalPartners: VjDgtPartner[] = [];
  const linkedContents = sampleN(rng, contents, 75);

  for (let i = 0; i < 110; i++) {
    const hasContent = i < 75;
    const linked = hasContent ? linkedContents[i] : null;

    // 75곳 중 40%(30곳) PARTNERNAME_KR 직접 입력, 나머지 null
    const useDirectName = !hasContent || i < 30;

    // CATEGORY: tour·activity·food·shopping 중 1개(80% = 88곳) 또는 2개(20% = 22곳)
    let primaryCat: GeneralCat;
    if (i < 4) {
      // 미리보기 상위 20행에 4종 일반 분류가 모두 드러나도록 보장
      primaryCat = GENERAL_CATS[i];
    } else if (linked) {
      primaryCat = chance(rng, 0.25) ? 'activity' : mapContentTypeToCat(linked.CONTENTS_TYPE);
    } else {
      primaryCat = GENERAL_CATS[i % GENERAL_CATS.length];
    }

    const cats: GeneralCat[] = [primaryCat];
    if (i % 5 === 4) {
      // 정확히 20% (22곳)에 2개 분류 부여
      const secondPool = GENERAL_CATS.filter((c) => c !== primaryCat);
      cats.push(pick(rng, secondPool));
    }
    const categoryCsv = sortCategories(cats);

    let partnerNameKr: string | null = null;
    if (useDirectName) {
      const { title } = makeVirtualSpotName(rng, SPOT_SUFFIXES[primaryCat], usedNames, i);
      partnerNameKr = title;
    }
    const displayBase = partnerNameKr ?? linked?.TITLE_KR ?? '제주 제휴처';

    // 좌표: 콘텐츠 연결 75곳 중 20%(15곳) 직접 입력, 콘텐츠 없는 35곳은 모두 직접 입력
    const hasCoords = !hasContent || i < 15;
    const latitude = hasCoords ? float(rng, 33.2, 33.56, 6) : null;
    const longitude = hasCoords ? float(rng, 126.15, 126.95, 6) : null;

    // 썸네일: 콘텐츠 없으면 필수, 있으면 30% 설정
    const thumbnail = !hasContent || chance(rng, 0.3)
      ? `/dummy/partner-${(i % 4) + 1}.svg`
      : null;

    // 포인트: 200(85%), 나머지 100·300·500
    const rewardPoint = chance(rng, 0.85) ? 200 : pick(rng, [100, 300, 500] as const);

    // 기간: 90% 설정(D0-300 ~ D0+400), 5% 이미 종료, 5% 비움
    let stday: string | null;
    let fnsday: string | null;
    if (i >= 104) {
      // 6건 (~5%) 비움
      stday = null;
      fnsday = null;
    } else if (i >= 99) {
      // 5건 (~5%) 이미 종료
      stday = ymdOffset(d0, -int(rng, 280, 340));
      fnsday = ymdOffset(d0, -int(rng, 5, 45));
    } else {
      stday = ymdOffset(d0, -int(rng, 180, 300));
      fnsday = ymdOffset(d0, int(rng, 180, 400));
    }

    // 위치 인증: y 85%(반경 1000 대부분, 일부 500·2000), n 15%
    const locationAuthYn: YN = chance(rng, 0.85) ? 'y' : 'n';
    const authRadius =
      locationAuthYn === 'y'
        ? chance(rng, 0.78)
          ? 1000
          : pick(rng, [500, 2000] as const)
        : null;

    // 사용여부 N 8곳 (일반 중 뒤쪽 8곳)
    const useYn: YN = i >= 102 ? 'n' : 'y';

    const catLabel = CAT_LABEL[primaryCat];
    const summaryKr = `${displayBase} 방문 인증 시 ${rewardPoint}P 적립 및 나우다 전용 혜택 제공`;
    const detailKr = makeDetailHtml(displayBase, catLabel);
    const benefit1Kr = '나우다 디지털 관광증 제시 시 입장·이용료 10% 할인';
    const benefit2Kr = '현장 QR 인증 완료 고객 대상 기념 엽서 또는 음료 1잔 증정';

    // 70%는 외국어 4개 채우고 노출 y, 나머지는 외국어 null·노출 n
    const hasForeign = i < 77;
    const fUseYn: YN = hasForeign ? 'y' : 'n';

    const created = dtAtOffset(rng, d0, -300, -10);
    const naverPlaceId = chance(rng, 0.6)
      ? String(int(rng, 10000000, 1999999999))
      : null;
    // 일반 110곳 중 정확히 11곳(10%)에 인증 완료 이미지 부여
    const successImage = i % 10 === 0 ? '/dummy/success-1.svg' : null;

    generalPartners.push({
      PARTNERID: '', // 아래 인터리브 배치 후 순번 부여
      CONTENTSID: linked ? linked.CONTENTSID : null,
      PARTNERNAME_KR: partnerNameKr,
      PARTNERNAME_EN: hasForeign && partnerNameKr ? `[EN] ${partnerNameKr}` : null,
      PARTNERNAME_JP: hasForeign && partnerNameKr ? `[JP] ${partnerNameKr}` : null,
      PARTNERNAME_CN: hasForeign && partnerNameKr ? `[ZH_CN] ${partnerNameKr}` : null,
      PARTNERNAME_ZH: hasForeign && partnerNameKr ? `[ZH_TW] ${partnerNameKr}` : null,
      CATEGORY: categoryCsv,
      REWARDPOINT: rewardPoint,
      STDAY: stday,
      FNSDAY: fnsday,
      THUMBNAIL: thumbnail,
      LATITUDE: latitude,
      LONGITUDE: longitude,
      NAVER_PLACE_ID: naverPlaceId,
      LOCATION_AUTHYN: locationAuthYn,
      AUTH_RADIUS: authRadius,
      SUCCESS_IMAGE: successImage,
      SUMMARY_KR: summaryKr,
      SUMMARY_EN: hasForeign ? `[EN] ${summaryKr}` : null,
      SUMMARY_JP: hasForeign ? `[JP] ${summaryKr}` : null,
      SUMMARY_CN: hasForeign ? `[ZH_CN] ${summaryKr}` : null,
      SUMMARY_ZH: hasForeign ? `[ZH_TW] ${summaryKr}` : null,
      DETAIL_DESCRIPTION_KR: detailKr,
      DETAIL_DESCRIPTION_EN: hasForeign ? makeForeignDetailHtml('EN', displayBase, catLabel) : null,
      DETAIL_DESCRIPTION_JP: hasForeign ? makeForeignDetailHtml('JP', displayBase, catLabel) : null,
      DETAIL_DESCRIPTION_CN: hasForeign ? makeForeignDetailHtml('ZH_CN', displayBase, catLabel) : null,
      DETAIL_DESCRIPTION_ZH: hasForeign ? makeForeignDetailHtml('ZH_TW', displayBase, catLabel) : null,
      BENEFIT_STEP1_KR: benefit1Kr,
      BENEFIT_STEP1_EN: hasForeign ? `[EN] ${benefit1Kr}` : null,
      BENEFIT_STEP1_JP: hasForeign ? `[JP] ${benefit1Kr}` : null,
      BENEFIT_STEP1_CN: hasForeign ? `[ZH_CN] ${benefit1Kr}` : null,
      BENEFIT_STEP1_ZH: hasForeign ? `[ZH_TW] ${benefit1Kr}` : null,
      BENEFIT_STEP2_KR: benefit2Kr,
      BENEFIT_STEP2_EN: hasForeign ? `[EN] ${benefit2Kr}` : null,
      BENEFIT_STEP2_JP: hasForeign ? `[JP] ${benefit2Kr}` : null,
      BENEFIT_STEP2_CN: hasForeign ? `[ZH_CN] ${benefit2Kr}` : null,
      BENEFIT_STEP2_ZH: hasForeign ? `[ZH_TW] ${benefit2Kr}` : null,
      USEYN_KR: 'y',
      USEYN_EN: fUseYn,
      USEYN_JP: fUseYn,
      USEYN_CN: fUseYn,
      USEYN_ZH: fUseYn,
      USEYN: useYn,
      OWNER: 'admin',
      CREATED: created,
      MODIFIER: 'admin',
      CHANGED: created,
    });
  }

  // 기타 10곳 생성 (기획서 7.6절 고정 명칭)
  const etcPartners: VjDgtPartner[] = ETC_PARTNER_SPECS.map((spec) => {
    const created = dtAtOffset(rng, d0, -280, -30);
    const summaryKr = `${spec.name} 전용 나우다 QR 포인트 적립 스팟`;
    const detailKr = makeDetailHtml(spec.name, CAT_LABEL.etc);
    const benefit1Kr = `QR 스캔 시 제주사랑포인트 ${spec.point}점 즉시 적립`;
    return {
      PARTNERID: '',
      CONTENTSID: null,
      PARTNERNAME_KR: spec.name,
      PARTNERNAME_EN: null,
      PARTNERNAME_JP: null,
      PARTNERNAME_CN: null,
      PARTNERNAME_ZH: null,
      CATEGORY: 'etc',
      REWARDPOINT: spec.point,
      STDAY: ymdOffset(d0, -300),
      FNSDAY: ymdOffset(d0, 400),
      THUMBNAIL: '/dummy/partner-etc.svg',
      LATITUDE: null,
      LONGITUDE: null,
      NAVER_PLACE_ID: null,
      LOCATION_AUTHYN: 'n',
      AUTH_RADIUS: null,
      SUCCESS_IMAGE: null,
      SUMMARY_KR: summaryKr,
      SUMMARY_EN: null,
      SUMMARY_JP: null,
      SUMMARY_CN: null,
      SUMMARY_ZH: null,
      DETAIL_DESCRIPTION_KR: detailKr,
      DETAIL_DESCRIPTION_EN: null,
      DETAIL_DESCRIPTION_JP: null,
      DETAIL_DESCRIPTION_CN: null,
      DETAIL_DESCRIPTION_ZH: null,
      BENEFIT_STEP1_KR: benefit1Kr,
      BENEFIT_STEP1_EN: null,
      BENEFIT_STEP1_JP: null,
      BENEFIT_STEP1_CN: null,
      BENEFIT_STEP1_ZH: null,
      BENEFIT_STEP2_KR: null,
      BENEFIT_STEP2_EN: null,
      BENEFIT_STEP2_JP: null,
      BENEFIT_STEP2_CN: null,
      BENEFIT_STEP2_ZH: null,
      USEYN_KR: 'y',
      USEYN_EN: 'n',
      USEYN_JP: 'n',
      USEYN_CN: 'n',
      USEYN_ZH: 'n',
      USEYN: spec.useYn,
      OWNER: 'admin',
      CREATED: created,
      MODIFIER: 'admin',
      CHANGED: created,
    };
  });

  // 미리보기 앞 20행에 tour·activity·food·shopping·etc 5개 분류가 모두 보이도록
  // 기타 10곳 중 첫 2곳을 인덱스 4, 15 근처에 배치하고 나머지를 고르게 섞음
  const partners: VjDgtPartner[] = [];
  let gIdx = 0;
  let eIdx = 0;
  const etcPositions = new Set([4, 15, 27, 39, 51, 63, 75, 87, 99, 119]);
  for (let pos = 0; pos < 120; pos++) {
    const row = etcPositions.has(pos) ? etcPartners[eIdx++] : generalPartners[gIdx++];
    row.PARTNERID = seq.next('PTN', 6);
    partners.push(row);
  }

  // QR 대장 (VJ_DGT_RGD_ID_STORE): 140건 = 제휴처 120개 각 1개 + 15곳 2개째 + 미연결 5개
  const stores: VjDgtRgdIdStore[] = [];
  const prevDayEnd = dayEndOffset(d0, -1);

  const displayNameOf = (p: VjDgtPartner): string => {
    if (p.PARTNERNAME_KR?.trim()) return p.PARTNERNAME_KR.trim();
    if (p.CONTENTSID) {
      const c = contentsById.get(p.CONTENTSID);
      if (c?.TITLE_KR) return c.TITLE_KR;
    }
    return '(이름 없음)';
  };

  // 1) 제휴처 120곳 각각 기본 TagID 1개
  for (const p of partners) {
    const dt = addMinutes(p.CREATED, int(rng, 1, 30), prevDayEnd);
    stores.push({
      STORECODE: seq.next('NWDQR', 5),
      STORENAME: displayNameOf(p),
      STORETYPE: 'QR',
      PARTNERID: p.PARTNERID,
      USEYN: 'y',
      CREATED: dt,
      CHANGED: dt,
    });
  }

  // 2) 그중 15곳(사용여부 Y 일반 제휴처)에 보조 TagID 1개씩 추가 (STORENAME은 제휴처 국문 표시명 그대로)
  const extraPartners = partners.filter((p) => p.USEYN === 'y' && p.CATEGORY !== 'etc').slice(0, 15);
  for (const p of extraPartners) {
    const dt = addMinutes(p.CREATED, int(rng, 60, 1440), prevDayEnd);
    stores.push({
      STORECODE: seq.next('NWDQR', 5),
      STORENAME: displayNameOf(p),
      STORETYPE: 'QR',
      PARTNERID: p.PARTNERID,
      USEYN: 'y',
      CREATED: dt,
      CHANGED: dt,
    });
  }

  // 3) 미연결 TagID 5개 (PARTNERID: null)
  for (let i = 1; i <= 5; i++) {
    const dt = dtAtOffset(rng, d0, -60, -1);
    stores.push({
      STORECODE: seq.next('NWDQR', 5),
      STORENAME: `미연결 QR 태그 ${i}`,
      STORETYPE: 'QR',
      PARTNERID: null,
      USEYN: 'y',
      CREATED: dt,
      CHANGED: dt,
    });
  }

  return {
    VJ_DGT_PARTNERS: partners,
    VJ_DGT_RGD_ID_STORE: stores,
  };
}
