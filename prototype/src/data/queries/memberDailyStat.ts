import dayjs from 'dayjs';
import { nowStr } from '../../lib/format';
import { useDb } from '../db';
import type { NwdMemberDailyStat } from '../types';
import { computeMemberDailyStat, toIsoDate } from './computeMemberDailyStat';

export { computeMemberDailyStat };

/**
 * 일별 회원 집계 모의 배치 (기획서 6.20절, T21)
 * 1) 어제 = 오늘 - 1일. 기존 행이 없으면 시작일 = 어제 - 89일(어제 포함 90일),
 *    있으면 시작일 = 가장 늦은 STAT_DATE + 1일.
 * 2) 시작일 ~ 어제까지 하루씩 계산해 행을 만든다(오늘·미래 날짜는 만들지 않음).
 * 3) rerunYesterday가 true이고 어제 행이 2단계 전부터 이미 있었으면 어제 행을 다시 계산해 덮어쓴다.
 * 4) 같은 STAT_DATE 행은 절대 중복 생성하지 않는다(PK 덮어쓰기).
 */
export function runDailyMemberStat(opts: { rerunYesterday: boolean }): {
  created: number;
  rerun: number;
} {
  const state = useDb.getState();
  const members = state.tables.VJ_DGT_RGD_ID;
  const existingRows = state.tables.NWD_MEMBER_DAILY_STAT;

  const now = dayjs();
  const runAt = nowStr(now);
  const yesterday = now.startOf('day').subtract(1, 'day');
  const yesterdayYmd = yesterday.format('YYYYMMDD');

  const byDate = new Map<string, NwdMemberDailyStat>();
  for (const row of existingRows) {
    byDate.set(row.STAT_DATE, row);
  }

  const hadYesterdayBefore = byDate.has(yesterdayYmd);

  let startDay: dayjs.Dayjs;
  if (byDate.size === 0) {
    startDay = yesterday.subtract(89, 'day');
  } else {
    let latestStatDate = '';
    for (const key of byDate.keys()) {
      if (key > latestStatDate) {
        latestStatDate = key;
      }
    }
    startDay = dayjs(toIsoDate(latestStatDate)).startOf('day').add(1, 'day');
  }

  let created = 0;
  let cursor = startDay;
  while (!cursor.isAfter(yesterday, 'day')) {
    const statDate = cursor.format('YYYYMMDD');
    const stats = computeMemberDailyStat(members, statDate);
    if (!byDate.has(statDate)) {
      created += 1;
    }
    byDate.set(statDate, {
      STAT_DATE: statDate,
      JOIN_CNT: stats.JOIN_CNT,
      WITHDRAW_CNT: stats.WITHDRAW_CNT,
      TOTAL_CNT: stats.TOTAL_CNT,
      RUN_AT: runAt,
    });
    cursor = cursor.add(1, 'day');
  }

  let rerun = 0;
  if (opts.rerunYesterday && hadYesterdayBefore) {
    const stats = computeMemberDailyStat(members, yesterdayYmd);
    byDate.set(yesterdayYmd, {
      STAT_DATE: yesterdayYmd,
      JOIN_CNT: stats.JOIN_CNT,
      WITHDRAW_CNT: stats.WITHDRAW_CNT,
      TOTAL_CNT: stats.TOTAL_CNT,
      RUN_AT: runAt,
    });
    rerun = 1;
  }

  if (created > 0 || rerun > 0 || byDate.size !== existingRows.length) {
    const nextRows = Array.from(byDate.values()).sort((a, b) =>
      b.STAT_DATE.localeCompare(a.STAT_DATE)
    );
    state.replaceRows('NWD_MEMBER_DAILY_STAT', nextRows);
  }

  return { created, rerun };
}
