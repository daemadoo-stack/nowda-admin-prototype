import type dayjs from 'dayjs';
import type {
  Audit,
  NwdStatPartner,
  NwdStatProgram,
  NwdStatProgramPartner,
  NwdStatSetting,
  StatOwnerType,
  VjDgtPartner,
} from '../types';
import { type SeedSeq, ymdOffset } from './random';

const UNIT_PRICES: Record<StatOwnerType, { benefit: number; spend: number; expected: number }> = {
  public: { benefit: 1000, spend: 3000, expected: 8000 },
  private: { benefit: 3000, spend: 20000, expected: 45000 },
  event: { benefit: 2000, spend: 10000, expected: 25000 },
};

const PROGRAM_PARTNER_INDICES = [2, 12, 22, 32, 42, 52, 62, 72, 82] as const;
const PROGRAM_START_OFFSETS: ReadonlyArray<number | null> = [
  null,
  null,
  null,
  null,
  null,
  null,
  -120,
  -60,
  -30,
];

function hasNonEtcCategory(category: string | null): boolean {
  if (!category) return false;
  return category
    .split(',')
    .map((c) => c.trim())
    .some((c) => c.length > 0 && c !== 'etc');
}

/**
 * 통계 설정 테이블 4종 시드 생성 (기획서 7.6절·T41, D-44)
 * - 난수 없이 결정적 규칙으로만 생성하며 기존 테이블 값은 바꾸지 않는다.
 * - NWD_STAT_PARTNER: 105행 (공영 33 · 민영 61 · 행사 11, 단가 null 12행)
 * - NWD_STAT_PROGRAM: 1행 (SPG000001 '제주 스팟 특화프로그램(예시)')
 * - NWD_STAT_PROGRAM_PARTNER: 9행 (앞 6곳 START_DATE null, 나머지 D0-120·D0-60·D0-30일)
 * - NWD_STAT_SETTING: 1행 (STEP2 / 10 / D0-90일 / 'public' / 'tour')
 */
export function buildStatisticsSeed(
  d0: dayjs.Dayjs,
  seq: SeedSeq,
  partners: readonly VjDgtPartner[]
): {
  NWD_STAT_PARTNER: NwdStatPartner[];
  NWD_STAT_PROGRAM: NwdStatProgram[];
  NWD_STAT_PROGRAM_PARTNER: NwdStatProgramPartner[];
  NWD_STAT_SETTING: NwdStatSetting[];
} {
  const statCreated = `${d0.startOf('day').subtract(180, 'day').format('YYYY-MM-DD')} 09:00:00`;
  const audit: Audit = {
    OWNER: 'admin',
    CREATED: statCreated,
    MODIFIER: 'admin',
    CHANGED: statCreated,
  };

  // 일반 제휴처 목록: CATEGORY에 etc 아닌 분류가 있는 곳(110곳)을 PARTNERID 오름차순(인덱스 i = 0부터)
  const generalPartners = partners
    .filter((p) => hasNonEtcCategory(p.CATEGORY))
    .sort((a, b) => (a.PARTNERID < b.PARTNERID ? -1 : a.PARTNERID > b.PARTNERID ? 1 : 0));

  const NWD_STAT_PARTNER: NwdStatPartner[] = [];
  for (let i = 0; i < generalPartners.length; i++) {
    // i % 20 = 19인 5곳은 행 없음(미지정 예시)
    if (i % 20 === 19) continue;

    const mod10 = i % 10;
    const ownerType: StatOwnerType =
      mod10 === 0 || mod10 === 3 || mod10 === 6
        ? 'public'
        : mod10 === 8
          ? 'event'
          : 'private';

    const nullPrice = i % 9 === 4;
    const prices = UNIT_PRICES[ownerType];

    NWD_STAT_PARTNER.push({
      PARTNERID: generalPartners[i].PARTNERID,
      OWNER_TYPE: ownerType,
      BENEFIT_AMT: nullPrice ? null : prices.benefit,
      SPEND_AMT: nullPrice ? null : prices.spend,
      EXPECTED_AMT: nullPrice ? null : prices.expected,
      ...audit,
    });
  }

  const programId = seq.next('SPG', 6);
  const NWD_STAT_PROGRAM: NwdStatProgram[] = [
    {
      PROGRAM_ID: programId,
      PROGRAM_NAME: '제주 스팟 특화프로그램(예시)',
      USEYN: 'y',
      ...audit,
    },
  ];

  // 일반 제휴처 목록 중 USEYN 'y'인 곳만 PARTNERID 오름차순(인덱스 j = 0부터)
  const activeGeneralPartners = generalPartners.filter((p) => p.USEYN === 'y');
  const NWD_STAT_PROGRAM_PARTNER: NwdStatProgramPartner[] = [];
  for (let idx = 0; idx < PROGRAM_PARTNER_INDICES.length; idx++) {
    const j = PROGRAM_PARTNER_INDICES[idx];
    const partner = activeGeneralPartners[j];
    if (!partner) continue;
    const startOffset = PROGRAM_START_OFFSETS[idx];
    NWD_STAT_PROGRAM_PARTNER.push({
      PROGRAM_ID: programId,
      PARTNERID: partner.PARTNERID,
      START_DATE: startOffset === null ? null : ymdOffset(d0, startOffset),
      USEYN: 'y',
      ...audit,
    });
  }

  const NWD_STAT_SETTING: NwdStatSetting[] = [
    {
      SETTING_ID: 'STEP2',
      STEP2_MIN_COUNT: 10,
      STEP2_START: ymdOffset(d0, -90),
      STEP2_OWNER_TYPES: 'public',
      STEP2_CATEGORIES: 'tour',
      ...audit,
    },
  ];

  return {
    NWD_STAT_PARTNER,
    NWD_STAT_PROGRAM,
    NWD_STAT_PROGRAM_PARTNER,
    NWD_STAT_SETTING,
  };
}
