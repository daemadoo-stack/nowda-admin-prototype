import type dayjs from 'dayjs';
import type {
  CodeStatus,
  IssueType,
  VjDgtCoupon,
  VjDgtCouponCode,
  VjDgtPartner,
  VjDgtRgdId,
  YN,
} from '../types';
import {
  addMinutes,
  chance,
  dayEndOffset,
  dtAtOffset,
  dtBetween,
  hexStr,
  int,
  sampleN,
  type SeedSeq,
  ymdOffset,
  ymdToDtEnd,
  ymdToDtStart,
} from './random';

type CouponSpec = {
  nameKr: string;
  descKr: string;
  issueType: IssueType;
  commonCode: string | null;
  useYn: YN;
  periodKind: 'active' | 'ended' | 'upcoming';
  hasEnglish: boolean;
  hasLink: boolean;
};

/** 기획서 7.6절 VJ_DGT_COUPON 12건 (공통 6, 개별 6, 사용여부 N 2, 종료 1, 예정 1, 영어 절반) */
const COUPON_SPECS: CouponSpec[] = [
  {
    nameKr: '나우다 환영 아메리카노 1,000원 할인',
    descKr: '제휴 카페에서 아메리카노 주문 시 1,000원 즉시 할인됩니다.',
    issueType: 'common',
    commonCode: 'NWD2026A',
    useYn: 'y',
    periodKind: 'active',
    hasEnglish: true,
    hasLink: true,
  },
  {
    nameKr: '제주 감귤 디저트 10% 할인 쿠폰',
    descKr: '디저트 메뉴 주문 시 10% 할인을 제공합니다.',
    issueType: 'common',
    commonCode: 'CAFE10',
    useYn: 'y',
    periodKind: 'active',
    hasEnglish: true,
    hasLink: false,
  },
  {
    nameKr: '흑돼지·향토음식 음료 1병 무료 쿠폰',
    descKr: '2인 이상 식사 주문 시 음료 1병을 무료로 제공합니다.',
    issueType: 'common',
    commonCode: 'JEJUFOOD',
    useYn: 'y',
    periodKind: 'active',
    hasEnglish: true,
    hasLink: true,
  },
  {
    nameKr: '관광지 입장권 2,000원 할인',
    descKr: '현장 매표소에서 쿠폰 제시 시 성인 입장권 2,000원 할인.',
    issueType: 'common',
    commonCode: 'TOUR2026',
    useYn: 'y',
    periodKind: 'ended',
    hasEnglish: false,
    hasLink: false,
  },
  {
    nameKr: '소품샵 3만원 이상 3,000원 할인',
    descKr: '제주 소품·기념품 3만원 이상 구매 시 사용 가능합니다.',
    issueType: 'common',
    commonCode: 'SHOP3000',
    useYn: 'y',
    periodKind: 'upcoming',
    hasEnglish: false,
    hasLink: true,
  },
  {
    nameKr: '체험 프로그램 15% 할인 (운영 중지)',
    descKr: '예약 체험 프로그램 결제 시 15% 할인 혜택을 제공합니다.',
    issueType: 'common',
    commonCode: 'ACTV15',
    useYn: 'n',
    periodKind: 'active',
    hasEnglish: false,
    hasLink: false,
  },
  {
    nameKr: '제주 오름 전망대 1인 무료 입장권',
    descKr: '선착순 1인 1매 개별 발행 입장 쿠폰입니다.',
    issueType: 'individual',
    commonCode: null,
    useYn: 'y',
    periodKind: 'active',
    hasEnglish: true,
    hasLink: true,
  },
  {
    nameKr: '한라봉 주스 1잔 교환권',
    descKr: '매장 카운터에서 개별 쿠폰번호를 제시하면 1잔으로 교환해 드립니다.',
    issueType: 'individual',
    commonCode: null,
    useYn: 'y',
    periodKind: 'active',
    hasEnglish: true,
    hasLink: false,
  },
  {
    nameKr: '해양 레저 체험 5,000원 이용권',
    descKr: '현장 결제 시 5,000원 차감되는 개별 이용권입니다.',
    issueType: 'individual',
    commonCode: null,
    useYn: 'y',
    periodKind: 'active',
    hasEnglish: true,
    hasLink: true,
  },
  {
    nameKr: '제주 감귤농장 수확 체험권',
    descKr: '감귤 수확 체험 1인 이용이 가능한 개별 발행 쿠폰입니다.',
    issueType: 'individual',
    commonCode: null,
    useYn: 'y',
    periodKind: 'active',
    hasEnglish: false,
    hasLink: false,
  },
  {
    nameKr: '돌담 소품샵 기념 엽서 세트 증정권',
    descKr: '매장 방문 후 쿠폰번호 확인 시 제주 엽서 세트를 증정합니다.',
    issueType: 'individual',
    commonCode: null,
    useYn: 'y',
    periodKind: 'active',
    hasEnglish: false,
    hasLink: true,
  },
  {
    nameKr: '시즌 한정 베이커리 교환권 (운영 중지)',
    descKr: '시그니처 베이커리 1개 교환권입니다.',
    issueType: 'individual',
    commonCode: null,
    useYn: 'n',
    periodKind: 'active',
    hasEnglish: false,
    hasLink: false,
  },
];

export function buildCouponsSeed(
  rng: () => number,
  d0: dayjs.Dayjs,
  seq: SeedSeq,
  partners: VjDgtPartner[],
  members: VjDgtRgdId[]
): {
  VJ_DGT_COUPON: VjDgtCoupon[];
  VJ_DGT_COUPON_CODE: VjDgtCouponCode[];
} {
  const prevDayEnd = dayEndOffset(d0, -1);
  const d0Ymd = ymdOffset(d0, 0);
  const activeGeneralPartners = partners.filter((p) => p.USEYN === 'y' && p.CATEGORY !== 'etc');
  const chosenPartners = sampleN(rng, activeGeneralPartners, COUPON_SPECS.length);

  const coupons: VjDgtCoupon[] = [];
  const couponCodes: VjDgtCouponCode[] = [];

  let indSeqIdx = 0;

  COUPON_SPECS.forEach((spec, idx) => {
    const couponId = seq.next('CPN', 6);
    const partner = chosenPartners[idx % chosenPartners.length];

    let stday: string;
    let fnsday: string;
    if (spec.periodKind === 'ended') {
      stday = ymdOffset(d0, -120);
      fnsday = ymdOffset(d0, -10);
    } else if (spec.periodKind === 'upcoming') {
      stday = ymdOffset(d0, 15);
      fnsday = ymdOffset(d0, 105);
    } else {
      stday = ymdOffset(d0, -90);
      fnsday = ymdOffset(d0, 180);
    }

    const created = dtAtOffset(rng, d0, -110, -25);

    const coupon: VjDgtCoupon = {
      COUPONID: couponId,
      COUPON_NAME_KR: spec.nameKr,
      PARTNERID: partner.PARTNERID,
      ISSUE_TYPE: spec.issueType,
      COMMON_CODE: spec.commonCode,
      STDAY: stday,
      FNSDAY: fnsday,
      LINK_URL: spec.hasLink ? `https://example.com/nowda/coupon/${couponId.toLowerCase()}` : null,
      USEYN: spec.useYn,
      COUPON_NAME_EN: spec.hasEnglish ? `[EN] ${spec.nameKr}` : null,
      COUPON_NAME_JP: null,
      COUPON_NAME_CN: null,
      COUPON_NAME_ZH: null,
      DETAIL_DESCRIPTION_KR: spec.descKr,
      DETAIL_DESCRIPTION_EN: spec.hasEnglish ? `[EN] ${spec.descKr}` : null,
      DETAIL_DESCRIPTION_JP: null,
      DETAIL_DESCRIPTION_CN: null,
      DETAIL_DESCRIPTION_ZH: null,
      USEYN_KR: 'y',
      USEYN_EN: spec.hasEnglish ? 'y' : 'n',
      USEYN_JP: 'n',
      USEYN_CN: 'n',
      USEYN_ZH: 'n',
      OWNER: 'admin',
      CREATED: created,
      MODIFIER: 'admin',
      CHANGED: created,
    };
    coupons.push(coupon);

    const usedCodesInCoupon = new Set<string>();
    const stdayStart = ymdToDtStart(stday);
    const fnsdayEnd = ymdToDtEnd(fnsday);
    const maxIssue = fnsdayEnd < prevDayEnd ? fnsdayEnd : prevDayEnd;
    const isUpcoming = spec.periodKind === 'upcoming' || stday > d0Ymd;

    if (spec.issueType === 'individual') {
      indSeqIdx += 1;
      const prefix = `IND${String(indSeqIdx).padStart(2, '0')}`;
      // 개별 쿠폰마다 30개: 운영 예정(STDAY > D0)이면 발행 대기(wait) 30개만 생성,
      // 그 외에는 대기 15 · 발급 9 · 사용 6 (발급·사용은 서로 다른 회원 15명)
      const eligibleMembers = isUpcoming
        ? []
        : members.filter((m) => m.CREATED <= maxIssue);
      const pickedMembers = isUpcoming ? [] : sampleN(rng, eligibleMembers, 15);

      for (let i = 0; i < 30; i++) {
        const codeStr = `${prefix}-${String(i + 1).padStart(4, '0')}`;
        usedCodesInCoupon.add(codeStr);

        let status: CodeStatus;
        let member: VjDgtRgdId | null = null;
        if (isUpcoming || i < 15) {
          status = 'wait';
        } else if (i < 24) {
          status = 'issued';
          member = pickedMembers[i - 15];
        } else {
          status = 'used';
          member = pickedMembers[i - 15];
        }

        let issuedDate: string | null = null;
        let usedDate: string | null = null;
        let lastUsedAt: string | null = null;
        let useCount = 0;

        if (member) {
          const baseMin = member.CREATED > created ? member.CREATED : created;
          const minIssue = stdayStart > baseMin ? stdayStart : baseMin;
          issuedDate = dtBetween(rng, minIssue, maxIssue);
          if (status === 'used') {
            usedDate = dtBetween(rng, issuedDate, maxIssue);
            lastUsedAt = usedDate;
            useCount = 1;
          }
        }

        couponCodes.push({
          CODEID: seq.next('CD', 8),
          COUPONID: couponId,
          COUPON_CODE: codeStr,
          CODE_STATUS: status,
          VJ_DGT_RGD_ID: member ? member.ID : null,
          USER_NAME: member ? member.NAME : null,
          ISSUED_DATE: issuedDate,
          USED_DATE: usedDate,
          USE_COUNT: useCount,
          LAST_USED_AT: lastUsedAt,
          USEYN: 'y',
          OWNER: 'admin',
          CREATED: created,
          MODIFIER: 'admin',
          CHANGED: lastUsedAt ?? issuedDate ?? created,
        });
      }
    } else {
      // D-22①: 운영 예정 공통 쿠폰(STDAY > D0, 시드 SHOP3000)에는 코드를 만들지 않는다.
      if (isUpcoming) {
        return;
      }

      // 운영 예정이 아닌 공통 쿠폰마다 회원 10~18명에게 {COMMON_CODE}-{대문자 16진수 10자리}
      // 발급 60%, 사용 40%. 사용은 USE_COUNT 1~3, 발급 중 20%는 USE_COUNT 1~2
      const eligibleMembers = members.filter((m) => m.CREATED <= maxIssue);
      const count = int(rng, 10, 18);
      const pickedMembers = sampleN(rng, eligibleMembers, count);
      const issuedLimit = Math.round(pickedMembers.length * 0.6);

      for (let i = 0; i < pickedMembers.length; i++) {
        const member = pickedMembers[i];
        let codeStr = `${spec.commonCode}-${hexStr(rng, 10, true)}`;
        while (usedCodesInCoupon.has(codeStr)) {
          codeStr = `${spec.commonCode}-${hexStr(rng, 10, true)}`;
        }
        usedCodesInCoupon.add(codeStr);

        const status: CodeStatus = i < issuedLimit ? 'issued' : 'used';
        const baseMin = member.CREATED > created ? member.CREATED : created;
        const minIssue = stdayStart > baseMin ? stdayStart : baseMin;
        const issuedDate = dtBetween(rng, minIssue, maxIssue);

        let usedDate: string | null = null;
        let lastUsedAt: string | null = null;
        let useCount = 0;

        if (status === 'used') {
          useCount = int(rng, 1, 3);
          usedDate = dtBetween(rng, issuedDate, maxIssue);
          lastUsedAt =
            useCount > 1
              ? addMinutes(usedDate, int(rng, 60, 4320), maxIssue)
              : usedDate;
        } else if (chance(rng, 0.2)) {
          // A-13: 사용 후 다시 받아 발급 완료 상태이면서 사용 횟수가 남아 있는 경우
          useCount = int(rng, 1, 2);
          usedDate = dtBetween(rng, issuedDate, maxIssue);
          lastUsedAt =
            useCount > 1
              ? addMinutes(usedDate, int(rng, 60, 1440), maxIssue)
              : usedDate;
        }

        couponCodes.push({
          CODEID: seq.next('CD', 8),
          COUPONID: couponId,
          COUPON_CODE: codeStr,
          CODE_STATUS: status,
          VJ_DGT_RGD_ID: member.ID,
          USER_NAME: member.NAME,
          ISSUED_DATE: issuedDate,
          USED_DATE: usedDate,
          USE_COUNT: useCount,
          LAST_USED_AT: lastUsedAt,
          USEYN: 'y',
          OWNER: 'admin',
          CREATED: issuedDate,
          MODIFIER: 'admin',
          CHANGED: lastUsedAt ?? issuedDate,
        });
      }
    }
  });

  return {
    VJ_DGT_COUPON: coupons,
    VJ_DGT_COUPON_CODE: couponCodes,
  };
}
