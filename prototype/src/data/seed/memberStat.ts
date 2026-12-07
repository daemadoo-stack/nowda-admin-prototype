import dayjs from 'dayjs';
import { computeMemberDailyStat } from '../queries/computeMemberDailyStat';
import {
  ERASED,
  WITHDRAWN_NAME,
  type NwdMemberDailyStat,
  type VjDgtPartner,
  type VjDgtRgdId,
  type VjDgtRgdIdStore,
  type VjDgtRgdIdVerificate,
} from '../types';
import { ROUTE_PARAMS } from './names';
import {
  chance,
  dayStartOffset,
  dtAtOffset,
  dtBetween,
  hexStr,
  int,
  mulberry32,
  pick,
} from './random';

export const MEMBER_STAT_SEED_NUMBER = 20261201;

/** 외국인 탈퇴 회원 4명의 인덱스 (36명 중 내국인 32명 · 외국인 4명, 끝쪽에도 외국인 행 포함) */
const FOREIGN_WITHDRAWN_INDICES = new Set([8, 17, 26, 35]);

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function uniqueHex32(rng: () => number, used: Set<string>): string {
  let id = hexStr(rng, 32, false);
  while (used.has(id)) {
    id = hexStr(rng, 32, false);
  }
  used.add(id);
  return id;
}

/** 지정 일자(d0 + dayOff)의 09:00:00 ~ 22:59:59 사이 일시 생성 */
function dtAtDayWindow(
  rng: () => number,
  d0: dayjs.Dayjs,
  dayOff: number,
  minHour = 9,
  maxHour = 22
): string {
  const datePart = d0.startOf('day').add(dayOff, 'day').format('YYYY-MM-DD');
  const hh = pad2(int(rng, minHour, maxHour));
  const mm = pad2(int(rng, 0, 59));
  const ss = pad2(int(rng, 0, 59));
  return `${datePart} ${hh}:${mm}:${ss}`;
}

/**
 * 탈퇴 회원 36명 및 그 인증 이력 60건 생성 (기획서 7.6·7.9절, T21)
 * - 기존 시드가 끝난 뒤 별도 난수(mulberry32(20261201))로 만들어 배열 끝에 붙인다.
 * - 이름 '탈퇴회원', 개인 식별 항목(GENDER·BIRTHYEAR·MOBILE·REGION·NATION) 저장값 '*'.
 * - 가입한 날 탈퇴 1명 제외 앞 24명에게 인증 1·2·3·4건씩(6명씩) 총 60건 생성.
 */
export function buildWithdrawnMembers(
  d0: dayjs.Dayjs,
  usedMemberIds: Set<string>,
  partners: VjDgtPartner[],
  stores: VjDgtRgdIdStore[],
  usedVerifIds: Set<string> = new Set(),
  rng: () => number = mulberry32(MEMBER_STAT_SEED_NUMBER)
): {
  withdrawnMembers: VjDgtRgdId[];
  withdrawnVerifications: VjDgtRgdIdVerificate[];
} {
  const baseDay = d0.startOf('day');
  const withdrawnMembers: VjDgtRgdId[] = [];

  for (let i = 0; i < 36; i++) {
    let created: string;
    let withdrawnAt: string;

    if (i === 0) {
      // 1명: 가입한 날 탈퇴 — CREATED D0-20일 10:00:00, WITHDRAWN_AT 같은 날 18:30:00
      const d20 = baseDay.subtract(20, 'day').format('YYYY-MM-DD');
      created = `${d20} 10:00:00`;
      withdrawnAt = `${d20} 18:30:00`;
    } else if (i <= 2) {
      // 2명: WITHDRAWN_AT D0-2일 (09:00~22:59), CREATED D0-365일~D0-100일
      withdrawnAt = dtAtDayWindow(rng, baseDay, -2);
      created = dtAtOffset(rng, baseDay, -365, -100);
    } else if (i <= 30) {
      // 28명: WITHDRAWN_AT D0-90일~D0-1일 (09:00~22:59), CREATED D0-365일~D0-100일
      const wOff = int(rng, -90, -1);
      withdrawnAt = dtAtDayWindow(rng, baseDay, wOff);
      created = dtAtOffset(rng, baseDay, -365, -100);
    } else {
      // 5명: WITHDRAWN_AT D0-60일~D0-1일 (09:00~22:59), CREATED D0-90일~(탈퇴일 전날)
      const wOff = int(rng, -60, -1);
      withdrawnAt = dtAtDayWindow(rng, baseDay, wOff);
      const cOff = int(rng, -90, wOff - 1);
      created = dtAtOffset(rng, baseDay, cOff, cOff);
    }

    const isForeign = FOREIGN_WITHDRAWN_INDICES.has(i);
    const hasRouteParam = chance(rng, 0.3) ? pick(rng, ROUTE_PARAMS) : null;

    withdrawnMembers.push({
      ID: uniqueHex32(rng, usedMemberIds),
      NAME: WITHDRAWN_NAME,
      GENDER: ERASED,
      BIRTHYEAR: ERASED,
      MOBILE: ERASED,
      REGION: ERASED,
      FRGN_YN: isForeign ? 'Y' : 'N',
      NATION: ERASED,
      LVL: 0,
      VERIFYCNT: 0,
      HAS_ROUTE_PARAM: hasRouteParam,
      JEJULOVEPOINT: 0,
      MARKETING_AGREE: null,
      MARKETING_AGREED_AT: null,
      CREATED: created,
      CHANGED: withdrawnAt,
      WITHDRAWN_AT: withdrawnAt,
    });
  }

  // 탈퇴 회원 인증 이력 60건 (가입 당일 탈퇴 1명 제외 앞 24명에게 1·2·3·4건씩 반복)
  const partnerById = new Map<string, VjDgtPartner>(partners.map((p) => [p.PARTNERID, p]));
  const activeStores = stores.filter((s) => {
    if (!s.PARTNERID) return false;
    const p = partnerById.get(s.PARTNERID);
    return p?.USEYN === 'y';
  });

  const windowStart = dayStartOffset(baseDay, -180);
  const withdrawnVerifications: VjDgtRgdIdVerificate[] = [];

  for (let j = 0; j < 24; j++) {
    const member = withdrawnMembers[j + 1];
    const count = (j % 4) + 1;
    const minStart = member.CREATED > windowStart ? member.CREATED : windowStart;
    let totalPoints = 0;

    for (let k = 0; k < count; k++) {
      const store = pick(rng, activeStores);
      const partner = partnerById.get(store.PARTNERID!)!;
      const created = dtBetween(rng, minStart, member.WITHDRAWN_AT!);

      withdrawnVerifications.push({
        ID: uniqueHex32(rng, usedVerifIds),
        STORECODE: store.STORECODE,
        VJ_DGT_RGD_ID: member.ID,
        PARTNERID: partner.PARTNERID,
        JEJULOVEPOINT: partner.REWARDPOINT,
        CREATED: created,
        CHANGED: created,
        REG_TYPE: 'app',
        USEYN: 'Y',
      });
      totalPoints += partner.REWARDPOINT;
    }

    member.VERIFYCNT = count;
    member.LVL = Math.min(10, Math.floor(count / 3));
    member.JEJULOVEPOINT = totalPoints;
  }

  return { withdrawnMembers, withdrawnVerifications };
}

/**
 * 일별 회원 집계 시드 90행 생성 (D0-90일 ~ D0-1일, 기획서 7.6절, T21)
 * - RUN_AT = 대상일자 다음 날 00:30:SS (단 D0-5일 행은 다음 날 09:30:12 재실행 예시)
 */
export function buildMemberDailyStatSeed(
  members: readonly VjDgtRgdId[],
  d0: dayjs.Dayjs,
  rng: () => number
): NwdMemberDailyStat[] {
  const baseDay = d0.startOf('day');
  const rows: NwdMemberDailyStat[] = [];

  for (let offset = -90; offset <= -1; offset++) {
    const statDay = baseDay.add(offset, 'day');
    const statDate = statDay.format('YYYYMMDD');
    const nextDayStr = statDay.add(1, 'day').format('YYYY-MM-DD');
    const ss = pad2(int(rng, 0, 59));
    const runAt = offset === -5 ? `${nextDayStr} 09:30:12` : `${nextDayStr} 00:30:${ss}`;
    const stats = computeMemberDailyStat(members, statDate);

    rows.push({
      STAT_DATE: statDate,
      JOIN_CNT: stats.JOIN_CNT,
      WITHDRAW_CNT: stats.WITHDRAW_CNT,
      TOTAL_CNT: stats.TOTAL_CNT,
      RUN_AT: runAt,
    });
  }

  // 대상일자 내림차순(어제가 맨 앞)으로 저장해 미리보기에서도 최근 행이 바로 보이게 함
  return rows.reverse();
}
