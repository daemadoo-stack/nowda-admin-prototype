import dayjs from 'dayjs';
import { nowStr } from '../../lib/format';
import type { DbTables } from '../types';
import { buildBadgesSeed } from './badges';
import { buildBoardsSeed } from './boards';
import { buildContentsSeed } from './contents';
import { buildCouponsSeed } from './coupons';
import { buildMainAndEventSeed } from './main';
import { buildMembersSeed } from './members';
import {
  buildMemberDailyStatSeed,
  buildWithdrawnMembers,
  MEMBER_STAT_SEED_NUMBER,
} from './memberStat';
import { buildPartnersAndStoresSeed } from './partners';
import { buildPointGrantsSeed } from './pointGrants';
import { buildPagesSeed } from './pages';
import { createSeq, mulberry32 } from './random';
import { buildStatisticsSeed } from './statistics';
import { buildPrivacyLogSeed, buildSystemSeed } from './system';
import { buildTermsSeed } from './terms';

export const SEED_VERSION = 14;
const SEED_NUMBER = 20261130;

export type DbMeta = {
  SEED_VERSION: number;
  SEEDED_AT: string;
  seq: Record<string, number>;
};

export function buildSeed(): { tables: DbTables; meta: DbMeta } {
  const seededAt = nowStr();
  const d0 = dayjs(seededAt).startOf('day');
  const rng = mulberry32(SEED_NUMBER);
  const seq = createSeq();

  // 0) 시스템 기본 테이블 (관리자·권한·공통코드)
  const system = buildSystemSeed(seededAt);

  // 1) 콘텐츠 (80)
  const MOCK_VJ_CONTENTS = buildContentsSeed(rng, seq);

  // 2) 제휴처 (120) → 3) QR 대장 (140)
  const { VJ_DGT_PARTNERS, VJ_DGT_RGD_ID_STORE } = buildPartnersAndStoresSeed(
    rng,
    d0,
    seq,
    MOCK_VJ_CONTENTS
  );

  // 4) 회원 (300) → 5) 인증 이력 (1,200) → 6) 승인적립 요청 (40)
  const { VJ_DGT_RGD_ID, VJ_DGT_RGD_ID_VERIFICATE, VJ_DGT_RGD_ID_APRV_REQ } =
    buildMembersSeed(rng, d0, seq, VJ_DGT_PARTNERS, VJ_DGT_RGD_ID_STORE);

  // 7) 쿠폰 (12) → 8) 쿠폰 코드 (228~270)
  const { VJ_DGT_COUPON, VJ_DGT_COUPON_CODE } = buildCouponsSeed(
    rng,
    d0,
    seq,
    VJ_DGT_PARTNERS,
    VJ_DGT_RGD_ID
  );

  // 9) 배지 정책 (18) → 10) 배지 획득 (250)
  const { VJ_DGT_BADGE_POLICY, VJ_DGT_BADGE_ACQUIRE } = buildBadgesSeed(
    rng,
    d0,
    seq,
    VJ_DGT_PARTNERS,
    VJ_DGT_RGD_ID,
    VJ_DGT_RGD_ID_VERIFICATE
  );

  // 11) 회원 집계 (VERIFYCNT · JEJULOVEPOINT · LVL)
  // 기획서 7.6절:
  // VERIFYCNT = 인증 이력 수
  // JEJULOVEPOINT = 인증 포인트 합 + 승인된 신청 포인트 합 + 획득 배지 보상 포인트 합
  // LVL = min(10, floor(VERIFYCNT / 3)) [A-09]
  const verifCntMap = new Map<string, number>();
  const verifPtsMap = new Map<string, number>();
  for (const v of VJ_DGT_RGD_ID_VERIFICATE) {
    if (!v.VJ_DGT_RGD_ID) continue;
    verifCntMap.set(v.VJ_DGT_RGD_ID, (verifCntMap.get(v.VJ_DGT_RGD_ID) ?? 0) + 1);
    verifPtsMap.set(
      v.VJ_DGT_RGD_ID,
      (verifPtsMap.get(v.VJ_DGT_RGD_ID) ?? 0) + v.JEJULOVEPOINT
    );
  }

  const aprvPtsMap = new Map<string, number>();
  for (const req of VJ_DGT_RGD_ID_APRV_REQ) {
    if (req.APRV_STS !== 'APRV') continue;
    aprvPtsMap.set(
      req.VJ_DGT_RGD_ID,
      (aprvPtsMap.get(req.VJ_DGT_RGD_ID) ?? 0) + req.APRV_REQ_PNT
    );
  }

  const badgeRewardById = new Map<string, number>(
    VJ_DGT_BADGE_POLICY.map((b) => [b.BADGEID, b.REWARDPOINT])
  );
  const badgePtsMap = new Map<string, number>();
  for (const acq of VJ_DGT_BADGE_ACQUIRE) {
    const reward = badgeRewardById.get(acq.BADGEID) ?? 0;
    if (reward > 0) {
      badgePtsMap.set(
        acq.VJ_DGT_RGD_ID,
        (badgePtsMap.get(acq.VJ_DGT_RGD_ID) ?? 0) + reward
      );
    }
  }

  for (const member of VJ_DGT_RGD_ID) {
    const cnt = verifCntMap.get(member.ID) ?? 0;
    member.VERIFYCNT = cnt;
    member.LVL = Math.min(10, Math.floor(cnt / 3));
    member.JEJULOVEPOINT =
      (verifPtsMap.get(member.ID) ?? 0) +
      (aprvPtsMap.get(member.ID) ?? 0) +
      (badgePtsMap.get(member.ID) ?? 0);
  }

  // 12) 배너 항목 시드 (14) · 테마여행 항목 시드 (21) · 이벤트 (10)
  const { bannerSeeds, themeSeeds, VJ_DGT_EVENT } = buildMainAndEventSeed(
    rng,
    d0,
    seq,
    MOCK_VJ_CONTENTS
  );

  // 13) 개인정보 다운로드 이력 (6)
  const NWD_PRIVACY_LOG = buildPrivacyLogSeed(d0, seq);

  // 14) 탈퇴 회원 (36) · 탈퇴 회원 인증 이력 (60) · 일별 회원 집계 (90) — 별도 난수(20261201)
  const statRng = mulberry32(MEMBER_STAT_SEED_NUMBER);
  const usedMemberIds = new Set(VJ_DGT_RGD_ID.map((m) => m.ID));
  const usedVerifIds = new Set(VJ_DGT_RGD_ID_VERIFICATE.map((v) => v.ID));
  const { withdrawnMembers, withdrawnVerifications } = buildWithdrawnMembers(
    d0,
    usedMemberIds,
    VJ_DGT_PARTNERS,
    VJ_DGT_RGD_ID_STORE,
    usedVerifIds,
    statRng
  );
  VJ_DGT_RGD_ID.push(...withdrawnMembers);
  VJ_DGT_RGD_ID_VERIFICATE.push(...withdrawnVerifications);

  const NWD_MEMBER_DAILY_STAT = buildMemberDailyStatSeed(VJ_DGT_RGD_ID, d0, statRng);

  // 14-1) 포인트 부여내역 (원장 1,500) · 변경 이력 (6) · 관리자 등록 인증 이력 (4, 인증 이력 배열 끝에 추가) — 별도 난수(20261207)
  // 탈퇴 회원·탈퇴 회원 인증 60건을 붙인 뒤에 만든다. 기존 시드의 난수 흐름·결과는 바뀌지 않는다.
  const { NWD_POINT_GRANT, NWD_POINT_GRANT_LOG } = buildPointGrantsSeed({
    d0,
    seq,
    members: VJ_DGT_RGD_ID,
    verifications: VJ_DGT_RGD_ID_VERIFICATE,
    aprvReqs: VJ_DGT_RGD_ID_APRV_REQ,
    badges: VJ_DGT_BADGE_POLICY,
    acquires: VJ_DGT_BADGE_ACQUIRE,
    partners: VJ_DGT_PARTNERS,
  });

  // 모든 회원(탈퇴 회원 포함)의 제주사랑포인트·인증회차·레벨을 원장·정상 인증 이력으로 다시 넣는다(회원 CHANGED는 바꾸지 않음)
  // JEJULOVEPOINT = 정상(USEYN 'y') 원장 내역 POINT 합, VERIFYCNT = 정상(USEYN 'Y') 인증 이력 수, LVL = min(10, floor(VERIFYCNT / 3)) [A-09]
  {
    const pointSum = new Map<string, number>();
    for (const g of NWD_POINT_GRANT) {
      if (g.USEYN !== 'y') continue;
      pointSum.set(g.VJ_DGT_RGD_ID, (pointSum.get(g.VJ_DGT_RGD_ID) ?? 0) + g.POINT);
    }
    const verifCnt = new Map<string, number>();
    for (const v of VJ_DGT_RGD_ID_VERIFICATE) {
      if (!v.VJ_DGT_RGD_ID || v.USEYN !== 'Y') continue;
      verifCnt.set(v.VJ_DGT_RGD_ID, (verifCnt.get(v.VJ_DGT_RGD_ID) ?? 0) + 1);
    }
    for (const member of VJ_DGT_RGD_ID) {
      const cnt = verifCnt.get(member.ID) ?? 0;
      member.JEJULOVEPOINT = pointSum.get(member.ID) ?? 0;
      member.VERIFYCNT = cnt;
      member.LVL = Math.min(10, Math.floor(cnt / 3));
    }
  }

  // 15) 나우다 약관 버전 (11)
  const NWD_TERMS_VERSION = buildTermsSeed(d0, seq);

  // 16) 게시판 (1) · 분류 (3) · 게시글 (12) · 첨부 (4)
  const { NWD_BOARD, NWD_BOARD_CATEGORY, NWD_BOARD_POST, NWD_BOARD_ATTACH } =
    buildBoardsSeed(d0, seq);

  // 17) 페이지 (2) · 게시 이력 (3) — 배너·테마여행 항목을 블록 langItems에 채움(D-45)
  const { NWD_PAGE, NWD_PAGE_REVISION } = buildPagesSeed(
    d0,
    seq,
    bannerSeeds,
    themeSeeds
  );

  // 18) 통계 설정 (D-44): 제휴처 속성 (105) · 특화프로그램 (1) · 참여업체 (9) · 2단계 기준 (1)
  const {
    NWD_STAT_PARTNER,
    NWD_STAT_PROGRAM,
    NWD_STAT_PROGRAM_PARTNER,
    NWD_STAT_SETTING,
  } = buildStatisticsSeed(d0, seq, VJ_DGT_PARTNERS);

  const tables: DbTables = {
    NWD_ADMIN: system.NWD_ADMIN,
    NWD_ROLE: system.NWD_ROLE,
    NWD_ROLE_MENU: system.NWD_ROLE_MENU,
    NWD_CODE_GROUP: system.NWD_CODE_GROUP,
    NWD_CODE: system.NWD_CODE,
    NWD_FILE: [],
    NWD_PRIVACY_LOG,
    NWD_MEMBER_DAILY_STAT,
    NWD_ADMIN_AUTH_CODE: [],
    NWD_LOGIN_LOG: [],
    MOCK_VJ_CONTENTS,
    VJ_DGT_RGD_ID,
    VJ_DGT_RGD_ID_VERIFICATE,
    VJ_DGT_RGD_ID_STORE,
    VJ_DGT_RGD_ID_APRV_REQ,
    VJ_DGT_PARTNERS,
    VJ_DGT_COUPON,
    VJ_DGT_COUPON_CODE,
    VJ_DGT_BADGE_POLICY,
    VJ_DGT_BADGE_ACQUIRE,
    VJ_DGT_EVENT,
    NWD_TERMS_VERSION,
    NWD_BOARD,
    NWD_BOARD_CATEGORY,
    NWD_BOARD_POST,
    NWD_BOARD_ATTACH,
    NWD_PAGE,
    NWD_PAGE_REVISION,
    NWD_POINT_GRANT,
    NWD_POINT_GRANT_LOG,
    NWD_STAT_PARTNER,
    NWD_STAT_PROGRAM,
    NWD_STAT_PROGRAM_PARTNER,
    NWD_STAT_SETTING,
  };

  const meta: DbMeta = {
    SEED_VERSION,
    SEEDED_AT: seededAt,
    seq: seq.snapshot(),
  };

  return { tables, meta };
}
