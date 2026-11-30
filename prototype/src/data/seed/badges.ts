import type dayjs from 'dayjs';
import type {
  GoodsType,
  VjDgtBadgeAcquire,
  VjDgtBadgePolicy,
  VjDgtPartner,
  VjDgtRgdId,
  VjDgtRgdIdVerificate,
  YN,
} from '../types';
import {
  chance,
  dayEndOffset,
  dtAtOffset,
  dtBetween,
  sampleN,
  type SeedSeq,
  shuffle,
  ymdOffset,
  ymdToDtEnd,
  ymdToDtStart,
} from './random';

type BadgeSpec = {
  nameKr: string;
  descKr: string;
  missionYn: YN;
  periodKind: 'general' | 'mission_active' | 'mission_ended' | 'mission_upcoming';
  goalCount: number;
  rewardPoint: number;
  goodsType: GoodsType;
  targetScope: 'all' | 'select';
  targetCat?: 'tour' | 'food' | 'activity' | 'shopping' | 'any';
  targetCount?: number;
  useYn: YN;
  hasForeign: boolean;
};

/**
 * 기획서 7.6절 VJ_DGT_BADGE_POLICY 18건:
 * - 일반 12(1·3·5·10·20·30·50·100회 + 지정 대상 4종)
 * - 미션 6(3개월 기간, 지정 3~8곳, 예정 1·종료 1)
 * - GOODS_TYPE: 미제공 10, 오프라인 5, 온라인 3
 * - REWARDPOINT: 0이 12개, 500·1000이 6개
 * - 사용여부 N: 2개
 */
const BADGE_SPECS: BadgeSpec[] = [
  // 일반 12건
  {
    nameKr: '첫 발걸음',
    descKr: '나우다 디지털 관광증 첫 QR 인증을 완료하면 획득하는 배지입니다.',
    missionYn: 'n',
    periodKind: 'general',
    goalCount: 1,
    rewardPoint: 0,
    goodsType: 'none',
    targetScope: 'all',
    useYn: 'y',
    hasForeign: true,
  },
  {
    nameKr: '제주 여행자 (3회)',
    descKr: '제휴처 인증 3회를 달성하면 지급되는 일반 배지입니다.',
    missionYn: 'n',
    periodKind: 'general',
    goalCount: 3,
    rewardPoint: 0,
    goodsType: 'none',
    targetScope: 'all',
    useYn: 'y',
    hasForeign: true,
  },
  {
    nameKr: '제주 단골 (5회)',
    descKr: '제휴처 인증 5회를 달성하면 지급되는 일반 배지입니다.',
    missionYn: 'n',
    periodKind: 'general',
    goalCount: 5,
    rewardPoint: 0,
    goodsType: 'none',
    targetScope: 'all',
    useYn: 'y',
    hasForeign: true,
  },
  {
    nameKr: '제주 탐험가 (10회)',
    descKr: '제휴처 인증 10회 달성 기념 배지입니다. 오프라인 기념품을 수령할 수 있습니다.',
    missionYn: 'n',
    periodKind: 'general',
    goalCount: 10,
    rewardPoint: 500,
    goodsType: 'offline',
    targetScope: 'all',
    useYn: 'y',
    hasForeign: true,
  },
  {
    nameKr: '제주 매니아 (20회)',
    descKr: '제휴처 인증 20회를 달성한 나우다 우수 회원 배지입니다.',
    missionYn: 'n',
    periodKind: 'general',
    goalCount: 20,
    rewardPoint: 500,
    goodsType: 'offline',
    targetScope: 'all',
    useYn: 'y',
    hasForeign: true,
  },
  {
    nameKr: '제주 달인 (30회)',
    descKr: '제휴처 인증 30회 달성 시 지급되는 배지입니다.',
    missionYn: 'n',
    periodKind: 'general',
    goalCount: 30,
    rewardPoint: 1000,
    goodsType: 'offline',
    targetScope: 'all',
    useYn: 'y',
    hasForeign: true,
  },
  {
    nameKr: '제주 마스터 (50회)',
    descKr: '제휴처 인증 50회 달성 기념 배지입니다. 온라인 상품 신청이 가능합니다.',
    missionYn: 'n',
    periodKind: 'general',
    goalCount: 50,
    rewardPoint: 1000,
    goodsType: 'online',
    targetScope: 'all',
    useYn: 'y',
    hasForeign: false,
  },
  {
    nameKr: '제주 레전드 (100회)',
    descKr: '제휴처 인증 100회를 달성한 최상위 배지입니다.',
    missionYn: 'n',
    periodKind: 'general',
    goalCount: 100,
    rewardPoint: 1000,
    goodsType: 'online',
    targetScope: 'all',
    useYn: 'y',
    hasForeign: false,
  },
  {
    nameKr: '관광지 탐험가',
    descKr: '지정된 제주 대표 관광지 5곳 인증에 도전하는 배지입니다.',
    missionYn: 'n',
    periodKind: 'general',
    goalCount: 5,
    rewardPoint: 0,
    goodsType: 'none',
    targetScope: 'select',
    targetCat: 'tour',
    targetCount: 5,
    useYn: 'y',
    hasForeign: true,
  },
  {
    nameKr: '맛집 미식가',
    descKr: '지정된 제주 식음료 제휴처 5곳을 인증하면 획득합니다.',
    missionYn: 'n',
    periodKind: 'general',
    goalCount: 5,
    rewardPoint: 0,
    goodsType: 'none',
    targetScope: 'select',
    targetCat: 'food',
    targetCount: 5,
    useYn: 'y',
    hasForeign: true,
  },
  {
    nameKr: '체험왕',
    descKr: '지정된 체험·레포츠 제휴처 4곳 인증 시 획득하는 배지입니다.',
    missionYn: 'n',
    periodKind: 'general',
    goalCount: 4,
    rewardPoint: 0,
    goodsType: 'none',
    targetScope: 'select',
    targetCat: 'activity',
    targetCount: 4,
    useYn: 'y',
    hasForeign: false,
  },
  {
    nameKr: '쇼핑 마스터',
    descKr: '지정된 쇼핑·소품샵 제휴처 4곳 인증 시 획득하는 배지입니다.',
    missionYn: 'n',
    periodKind: 'general',
    goalCount: 4,
    rewardPoint: 0,
    goodsType: 'none',
    targetScope: 'select',
    targetCat: 'shopping',
    targetCount: 4,
    useYn: 'n',
    hasForeign: false,
  },
  // 미션 6건 (3개월 기간, 지정 3~8곳, 예정 1·종료 1)
  {
    nameKr: '감귤 챌린지',
    descKr: '제철 감귤 체험과 카페 스팟을 방문해 인증하는 시즌 미션입니다.',
    missionYn: 'y',
    periodKind: 'mission_active',
    goalCount: 3,
    rewardPoint: 500,
    goodsType: 'offline',
    targetScope: 'select',
    targetCat: 'any',
    targetCount: 5,
    useYn: 'y',
    hasForeign: true,
  },
  {
    nameKr: '오름 완주 미션',
    descKr: '지정된 제주 오름·자연 스팟을 완주하면 온라인 기념품을 신청할 수 있습니다.',
    missionYn: 'y',
    periodKind: 'mission_active',
    goalCount: 3,
    rewardPoint: 0,
    goodsType: 'online',
    targetScope: 'select',
    targetCat: 'tour',
    targetCount: 4,
    useYn: 'y',
    hasForeign: false,
  },
  {
    nameKr: '제주 카페 투어 미션',
    descKr: '제주 감성 카페 6곳 중 2곳 이상 인증하는 미션 배지입니다.',
    missionYn: 'y',
    periodKind: 'mission_active',
    goalCount: 2,
    rewardPoint: 0,
    goodsType: 'offline',
    targetScope: 'select',
    targetCat: 'food',
    targetCount: 6,
    useYn: 'y',
    hasForeign: false,
  },
  {
    nameKr: '동쪽 해안 스탬프 미션',
    descKr: '동부 해안 제휴처 3곳을 둘러보는 스탬프 미션입니다.',
    missionYn: 'y',
    periodKind: 'mission_active',
    goalCount: 3,
    rewardPoint: 0,
    goodsType: 'none',
    targetScope: 'select',
    targetCat: 'any',
    targetCount: 3,
    useYn: 'y',
    hasForeign: false,
  },
  {
    nameKr: '가을 감성 투어 (종료)',
    descKr: '지난 시즌 진행된 가을 테마 투어 미션 배지입니다.',
    missionYn: 'y',
    periodKind: 'mission_ended',
    goalCount: 2,
    rewardPoint: 0,
    goodsType: 'none',
    targetScope: 'select',
    targetCat: 'any',
    targetCount: 4,
    useYn: 'n',
    hasForeign: false,
  },
  {
    nameKr: '새해 첫 일출 미션 (예정)',
    descKr: '다가오는 시즌 오픈 예정인 일출 명소 투어 미션입니다.',
    missionYn: 'y',
    periodKind: 'mission_upcoming',
    goalCount: 3,
    rewardPoint: 0,
    goodsType: 'none',
    targetScope: 'select',
    targetCat: 'any',
    targetCount: 8,
    useYn: 'y',
    hasForeign: false,
  },
];

export function buildBadgesSeed(
  rng: () => number,
  d0: dayjs.Dayjs,
  seq: SeedSeq,
  partners: VjDgtPartner[],
  members: VjDgtRgdId[],
  verifications: VjDgtRgdIdVerificate[]
): {
  VJ_DGT_BADGE_POLICY: VjDgtBadgePolicy[];
  VJ_DGT_BADGE_ACQUIRE: VjDgtBadgeAcquire[];
} {
  const prevDayEnd = dayEndOffset(d0, -1);
  const prevDayYmd = ymdOffset(d0, -1);
  const activeGeneralPartners = partners.filter((p) => p.USEYN === 'y' && p.CATEGORY !== 'etc');

  const partnersByCat = (cat: 'tour' | 'food' | 'activity' | 'shopping' | 'any'): VjDgtPartner[] => {
    if (cat === 'any') return activeGeneralPartners;
    return activeGeneralPartners.filter((p) =>
      (p.CATEGORY ?? '').split(',').map((s) => s.trim()).includes(cat)
    );
  };

  // 1) 배지 정책 18건
  const policies: VjDgtBadgePolicy[] = BADGE_SPECS.map((spec, idx) => {
    const badgeId = seq.next('BDG', 6);

    let stday: string;
    let fnsday: string;
    if (spec.periodKind === 'general') {
      stday = ymdOffset(d0, -330);
      fnsday = ymdOffset(d0, 400);
    } else if (spec.periodKind === 'mission_ended') {
      stday = ymdOffset(d0, -110);
      fnsday = ymdOffset(d0, -20);
    } else if (spec.periodKind === 'mission_upcoming') {
      stday = ymdOffset(d0, 15);
      fnsday = ymdOffset(d0, 105);
    } else {
      stday = ymdOffset(d0, -45);
      fnsday = ymdOffset(d0, 45);
    }

    const targetPartnerIds =
      spec.targetScope === 'select'
        ? sampleN(rng, partnersByCat(spec.targetCat ?? 'any'), spec.targetCount ?? 4).map(
            (p) => p.PARTNERID
          )
        : [];

    const created = dtAtOffset(rng, d0, -320, -20);
    const fUse: YN = spec.hasForeign ? 'y' : 'n';

    return {
      BADGEID: badgeId,
      BADGE_NAME_KR: spec.nameKr,
      MISSIONYN: spec.missionYn,
      TARGET_SCOPE: spec.targetScope,
      TARGET_PARTNERIDS: targetPartnerIds,
      GOAL_COUNT: spec.goalCount,
      REWARDPOINT: spec.rewardPoint,
      GOODS_TYPE: spec.goodsType,
      GOODS_URL: spec.goodsType === 'online' ? 'https://example.com/goods/apply' : null,
      STDAY: stday,
      FNSDAY: fnsday,
      BADGE_IMAGE: `/dummy/badge-${(idx % 6) + 1}.svg`,
      USEYN: spec.useYn,
      BADGE_NAME_EN: spec.hasForeign ? `[EN] ${spec.nameKr}` : null,
      BADGE_NAME_JP: spec.hasForeign ? `[JP] ${spec.nameKr}` : null,
      BADGE_NAME_CN: spec.hasForeign ? `[ZH_CN] ${spec.nameKr}` : null,
      BADGE_NAME_ZH: spec.hasForeign ? `[ZH_TW] ${spec.nameKr}` : null,
      DETAIL_DESCRIPTION_KR: spec.descKr,
      DETAIL_DESCRIPTION_EN: spec.hasForeign ? `[EN] ${spec.descKr}` : null,
      DETAIL_DESCRIPTION_JP: spec.hasForeign ? `[JP] ${spec.descKr}` : null,
      DETAIL_DESCRIPTION_CN: spec.hasForeign ? `[ZH_CN] ${spec.descKr}` : null,
      DETAIL_DESCRIPTION_ZH: spec.hasForeign ? `[ZH_TW] ${spec.descKr}` : null,
      USEYN_KR: 'y',
      USEYN_EN: fUse,
      USEYN_JP: fUse,
      USEYN_CN: fUse,
      USEYN_ZH: fUse,
      OWNER: 'admin',
      CREATED: created,
      MODIFIER: 'admin',
      CHANGED: created,
    };
  });

  // 2) 배지 획득 250건
  // 회원별 실제 인증 이력 수 계산 (IR-01 및 VERIFYCNT >= GOAL_COUNT 조건 보장)
  const verifCountByMember = new Map<string, number>();
  for (const v of verifications) {
    if (!v.VJ_DGT_RGD_ID) continue;
    verifCountByMember.set(v.VJ_DGT_RGD_ID, (verifCountByMember.get(v.VJ_DGT_RGD_ID) ?? 0) + 1);
  }

  type Candidate = {
    badge: VjDgtBadgePolicy;
    member: VjDgtRgdId;
    minStart: string;
    maxEnd: string;
  };

  // 배지 기간이 이미 시작된(STDAY <= D0-1일) 배지 대상으로 유효 (배지, 회원) 후보 수집
  const candidatesByBadge: Candidate[][] = [];
  for (const badge of policies) {
    if (badge.STDAY > prevDayYmd) continue;
    const badgeStart = ymdToDtStart(badge.STDAY);
    const badgeEnd = ymdToDtEnd(badge.FNSDAY);
    const maxEnd = badgeEnd < prevDayEnd ? badgeEnd : prevDayEnd;

    const list: Candidate[] = [];
    for (const member of members) {
      const vc = verifCountByMember.get(member.ID) ?? 0;
      if (vc < badge.GOAL_COUNT) continue;
      const minStart = member.CREATED > badgeStart ? member.CREATED : badgeStart;
      if (minStart > maxEnd) continue;
      list.push({ badge, member, minStart, maxEnd });
    }
    if (list.length > 0) {
      candidatesByBadge.push(shuffle(rng, list));
    }
  }

  // 라운드 로빈으로 배지마다 골고루 250건 추출 (U-02 중복 없음)
  const selected: Candidate[] = [];
  const cursors = candidatesByBadge.map(() => 0);
  while (selected.length < 250) {
    let addedInRound = false;
    for (let b = 0; b < candidatesByBadge.length && selected.length < 250; b++) {
      const idx = cursors[b];
      if (idx < candidatesByBadge[b].length) {
        selected.push(candidatesByBadge[b][idx]);
        cursors[b] = idx + 1;
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
  }

  const acquires: VjDgtBadgeAcquire[] = selected.map((cand) => {
    const acquireDate = dtBetween(rng, cand.minStart, cand.maxEnd);
    const goodsReceiveYn: YN =
      cand.badge.GOODS_TYPE !== 'none' && chance(rng, 0.3) ? 'y' : 'n';

    return {
      ACQUIREID: seq.next('ACQ', 8),
      BADGEID: cand.badge.BADGEID,
      VJ_DGT_RGD_ID: cand.member.ID,
      USER_NAME: cand.member.NAME,
      USER_PHONE: cand.member.MOBILE,
      ACQUIRE_DATE: acquireDate,
      GOODS_RECEIVEYN: goodsReceiveYn,
      USEYN: 'y',
      OWNER: 'admin',
      CREATED: acquireDate,
      MODIFIER: 'admin',
      CHANGED: acquireDate,
    };
  });

  acquires.sort((a, b) =>
    a.ACQUIRE_DATE < b.ACQUIRE_DATE ? 1 : a.ACQUIRE_DATE > b.ACQUIRE_DATE ? -1 : 0
  );

  return {
    VJ_DGT_BADGE_POLICY: policies,
    VJ_DGT_BADGE_ACQUIRE: acquires,
  };
}
