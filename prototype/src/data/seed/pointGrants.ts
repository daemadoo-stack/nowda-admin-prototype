import dayjs from 'dayjs';
import type {
  NwdPointGrant,
  NwdPointGrantLog,
  PointGrantSnapshot,
  VjDgtBadgeAcquire,
  VjDgtBadgePolicy,
  VjDgtPartner,
  VjDgtRgdId,
  VjDgtRgdIdAprvReq,
  VjDgtRgdIdVerificate,
} from '../types';
import { hexStr, int, mulberry32, sampleN, shuffle, type SeedSeq } from './random';

/** 포인트 부여내역 시드 전용 난수(기존 시드 난수 20261130·20261201과 따로 쓴다) */
export const POINT_GRANT_SEED_NUMBER = 20261207;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function dayStr(d0: dayjs.Dayjs, offset: number): string {
  return d0.startOf('day').add(offset, 'day').format('YYYY-MM-DD');
}

function memberCreatedDay(m: VjDgtRgdId): string {
  return m.CREATED.slice(0, 10);
}

/**
 * 포인트 부여내역(원장) 시드 (기획서 7.6절, T38)
 * ① 자동 방문인증 1,260 ② 신청 승인 20 ③ 자동 배지획득 51 ④ 자동 탐나는전 160
 * ⑤ 관리자 부여 9건 + 자동 내역 변경 2건 + 변경 이력 6건 + 관리자 등록 인증 이력 4건(verifications 배열 끝에 붙임)
 * ⑥ 가입 서약(D-43, T39) 자동 333 + 관리자 부여 1 — 난수를 쓰지 않고 ①~⑤ 뒤에 붙인다(기존 GRANTID 불변).
 * 난수는 mulberry32(20261207) 하나만 쓴다. 회원 JEJULOVEPOINT·VERIFYCNT·LVL 다시 계산은 호출한 쪽(seed/index.ts)이 한다.
 */
export function buildPointGrantsSeed(args: {
  d0: dayjs.Dayjs;
  seq: SeedSeq;
  members: readonly VjDgtRgdId[];
  verifications: VjDgtRgdIdVerificate[];
  aprvReqs: readonly VjDgtRgdIdAprvReq[];
  badges: readonly VjDgtBadgePolicy[];
  acquires: readonly VjDgtBadgeAcquire[];
  partners: readonly VjDgtPartner[];
}): { NWD_POINT_GRANT: NwdPointGrant[]; NWD_POINT_GRANT_LOG: NwdPointGrantLog[] } {
  const { d0, seq, members, verifications, aprvReqs, badges, acquires, partners } = args;
  const rng = mulberry32(POINT_GRANT_SEED_NUMBER);
  const base = d0.startOf('day');

  const grants: NwdPointGrant[] = [];
  const logs: NwdPointGrantLog[] = [];

  const memberById = new Map(members.map((m) => [m.ID, m]));
  const badgeById = new Map(badges.map((b) => [b.BADGEID, b]));

  const newGrant = (
    fields: Omit<NwdPointGrant, 'GRANTID' | 'OWNER' | 'CREATED' | 'MODIFIER' | 'CHANGED'>
  ): NwdPointGrant => {
    const owner = fields.GRANTED_BY ?? 'admin';
    const grant: NwdPointGrant = {
      GRANTID: seq.next('PNT', 8),
      ...fields,
      OWNER: owner,
      CREATED: fields.GRANT_AT,
      MODIFIER: owner,
      CHANGED: fields.GRANT_AT,
    };
    grants.push(grant);
    return grant;
  };

  // ① 자동 방문인증 — REG_TYPE 'app' 인증 이력을 배열 순서대로 1건씩
  for (const v of verifications) {
    if (v.REG_TYPE !== 'app') continue;
    newGrant({
      VJ_DGT_RGD_ID: v.VJ_DGT_RGD_ID as string,
      POINT_TYPE: 'VISIT',
      POINT: v.JEJULOVEPOINT,
      GRANT_METHOD: 'auto',
      GRANT_AT: v.CREATED,
      GRANTED_BY: null,
      PARTNERID: v.PARTNERID,
      VERIFICATE_ID: v.ID,
      APRV_REQ_ID: null,
      BADGEID: null,
      ACQUIREID: null,
      MEMO: null,
      USEYN: 'y',
    });
  }
  const autoVisitGrants = grants.slice();

  // ② 신청 승인 — APRV 신청마다
  for (const req of aprvReqs) {
    if (req.APRV_STS !== 'APRV') continue;
    newGrant({
      VJ_DGT_RGD_ID: req.VJ_DGT_RGD_ID,
      POINT_TYPE: 'HOMETOWN',
      POINT: req.APRV_REQ_PNT,
      GRANT_METHOD: 'approval',
      GRANT_AT: req.APRV_ACT_DTM as string,
      GRANTED_BY: req.APRV_ACTOR_ID,
      PARTNERID: null,
      VERIFICATE_ID: null,
      APRV_REQ_ID: req.APRV_REQ_ID,
      BADGEID: null,
      ACQUIREID: null,
      MEMO: null,
      USEYN: 'y',
    });
  }

  // ③ 자동 배지획득 — 보상 포인트 1 이상인 배지의 획득 행마다(사용여부와 무관)
  for (const acq of acquires) {
    const badge = badgeById.get(acq.BADGEID);
    if (!badge || badge.REWARDPOINT < 1) continue;
    newGrant({
      VJ_DGT_RGD_ID: acq.VJ_DGT_RGD_ID,
      POINT_TYPE: 'BADGE',
      POINT: badge.REWARDPOINT,
      GRANT_METHOD: 'auto',
      GRANT_AT: acq.ACQUIRE_DATE,
      GRANTED_BY: null,
      PARTNERID: null,
      VERIFICATE_ID: null,
      APRV_REQ_ID: null,
      BADGEID: acq.BADGEID,
      ACQUIREID: acq.ACQUIREID,
      MEMO: null,
      USEYN: 'y',
    });
  }

  // ④ 자동 탐나는전 — 보유 내국인 회원 중 가입 30일 이상
  const tamnaCutoffDay = dayStr(d0, -30);
  const tamnaTargets = members.filter(
    (m) => m.FRGN_YN === 'N' && !m.WITHDRAWN_AT && memberCreatedDay(m) <= tamnaCutoffDay
  );
  const limitMember = [...tamnaTargets].sort((a, b) => {
    if (a.CREATED !== b.CREATED) return a.CREATED < b.CREATED ? -1 : 1;
    return a.ID < b.ID ? -1 : a.ID > b.ID ? 1 : 0;
  })[0];

  const tamnaBase = {
    POINT_TYPE: 'TAMNA' as const,
    POINT: 100,
    GRANT_METHOD: 'auto' as const,
    GRANTED_BY: null,
    PARTNERID: null,
    VERIFICATE_ID: null,
    APRV_REQ_ID: null,
    BADGEID: null,
    ACQUIREID: null,
    MEMO: null,
    USEYN: 'y' as const,
  };

  // 한도 회원: D0가 속한 해의 1월 1일 ~ D0-1일 사이 20건
  {
    const jan1 = base.startOf('year');
    const days = base.diff(jan1, 'day');
    for (let i = 0; i < 20; i++) {
      let when: string;
      if (days === 0) {
        when = `${base.format('YYYY-MM-DD')} 00:00:${pad2(i + 1)}`;
      } else {
        const date = jan1.add(Math.floor((i * days) / 20), 'day').format('YYYY-MM-DD');
        when = `${date} 04:00:${pad2(i)}`;
      }
      if (when < limitMember.CREATED) {
        when = dayjs(limitMember.CREATED).add(1, 'hour').format('YYYY-MM-DD HH:mm:ss');
      }
      newGrant({ ...tamnaBase, VJ_DGT_RGD_ID: limitMember.ID, GRANT_AT: when });
    }
  }

  // 나머지: 한도 회원을 뺀 대상에서 난수로 40명, 2·3·4·5건씩 반복(10명씩)
  const tamnaOthers = sampleN(
    rng,
    tamnaTargets.filter((m) => m.ID !== limitMember.ID),
    40
  );
  const tamnaCounts = [2, 3, 4, 5];
  const minDay180 = dayStr(d0, -180);
  const maxDay = dayStr(d0, -1);
  tamnaOthers.forEach((m, idx) => {
    const count = tamnaCounts[idx % 4];
    const afterCreated = dayjs(m.CREATED).add(1, 'day').format('YYYY-MM-DD');
    const lo = afterCreated > minDay180 ? afterCreated : minDay180;
    const span = dayjs(maxDay).diff(dayjs(lo), 'day');
    for (let k = 0; k < count; k++) {
      const offset = int(rng, 0, Math.max(0, span));
      const date = dayjs(lo).add(offset, 'day').format('YYYY-MM-DD');
      const mm = pad2(int(rng, 0, 59));
      const ss = pad2(int(rng, 0, 59));
      newGrant({ ...tamnaBase, VJ_DGT_RGD_ID: m.ID, GRANT_AT: `${date} 04:${mm}:${ss}` });
    }
  });

  // ⑤ 관리자 부여 9건 + 자동 내역 변경 2건
  const usedMemberIds = new Set<string>([limitMember.ID, ...tamnaOthers.map((m) => m.ID)]);
  const poolCutoffDay = dayStr(d0, -61);
  const pool = shuffle(
    rng,
    members.filter(
      (m) =>
        m.FRGN_YN === 'N' &&
        !m.WITHDRAWN_AT &&
        memberCreatedDay(m) <= poolCutoffDay &&
        !usedMemberIds.has(m.ID)
    )
  );
  const poolUsed = new Set<string>();
  const takePool = (extra?: (m: VjDgtRgdId) => boolean): VjDgtRgdId => {
    const found = pool.find((m) => !poolUsed.has(m.ID) && (!extra || extra(m)));
    if (!found) throw new Error('포인트 부여내역 시드: 관리자 부여용 회원 풀이 부족합니다.');
    poolUsed.add(found.ID);
    return found;
  };

  const generalPartners = shuffle(
    rng,
    partners.filter(
      (p) =>
        p.USEYN === 'y' &&
        !(p.CATEGORY ?? '')
          .split(',')
          .map((s) => s.trim())
          .includes('etc') &&
        p.REWARDPOINT === 200
    )
  );
  const [gp1, gp2, gp3] = generalPartners;
  if (!gp1 || !gp2 || !gp3) throw new Error('포인트 부여내역 시드: 일반 제휴처가 부족합니다.');

  const partner2000 = partners.find((p) => p.PARTNERNAME_KR === '나우다 포인트 2000점');
  if (!partner2000) throw new Error('포인트 부여내역 시드: 나우다 포인트 2000점 제휴처가 없습니다.');
  const explorerBadge = badges.find((b) => b.BADGE_NAME_KR === '제주 탐험가 (10회)');
  if (!explorerBadge) throw new Error('포인트 부여내역 시드: 제주 탐험가 (10회) 배지가 없습니다.');

  const at = (offset: number, time: string): string => `${dayStr(d0, offset)} ${time}`;

  const manualBase = {
    GRANT_METHOD: 'manual' as const,
    APRV_REQ_ID: null,
    ACQUIREID: null,
    USEYN: 'y' as const,
  };

  const snap = (g: NwdPointGrant, patch: Partial<PointGrantSnapshot> = {}): PointGrantSnapshot => ({
    POINT: g.POINT,
    PARTNERID: g.PARTNERID,
    BADGEID: g.BADGEID,
    MEMO: g.MEMO,
    USEYN: g.USEYN,
    ...patch,
  });

  /** 변경 이력 1건 추가 + 그 내역의 MODIFIER·CHANGED 갱신 */
  const addLog = (
    grant: NwdPointGrant,
    action: 'update' | 'delete',
    when: string,
    adminId: string,
    reason: string,
    before: PointGrantSnapshot,
    after: PointGrantSnapshot
  ): void => {
    logs.push({
      LOGID: seq.next('PGL', 8),
      GRANTID: grant.GRANTID,
      ACTION: action,
      BEFORE: before,
      AFTER: after,
      REASON: reason,
      ADMIN_ID: adminId,
      CREATED: when,
    });
    grant.MODIFIER = adminId;
    grant.CHANGED = when;
  };

  // A1·A2 대상은 M1~M9를 넣기 전 ① 내역에서 고른다
  const a1Limit = `${dayStr(d0, -10)} 00:00:00`;
  const a1Target = autoVisitGrants
    .filter((g) => g.POINT === 500 && g.GRANT_AT < a1Limit)
    .sort((a, b) => (a.GRANT_AT < b.GRANT_AT ? -1 : a.GRANT_AT > b.GRANT_AT ? 1 : 0))[0];
  const a2Limit = `${dayStr(d0, -3)} 00:00:00`;
  const a2Target = autoVisitGrants
    .filter(
      (g) =>
        g.POINT === 200 &&
        g.GRANT_AT < a2Limit &&
        memberById.get(g.VJ_DGT_RGD_ID)?.WITHDRAWN_AT == null &&
        g !== a1Target
    )
    .sort((a, b) => (a.GRANT_AT < b.GRANT_AT ? 1 : a.GRANT_AT > b.GRANT_AT ? -1 : 0))[0];

  // M1
  const m1Member = takePool();
  const m1 = newGrant({
    ...manualBase,
    VJ_DGT_RGD_ID: m1Member.ID,
    POINT_TYPE: 'VISIT',
    POINT: 200,
    GRANT_AT: at(-50, '14:20:00'),
    GRANTED_BY: 'operator',
    PARTNERID: gp1.PARTNERID,
    VERIFICATE_ID: null,
    BADGEID: null,
    MEMO: 'QR 인식 오류 민원 — 방문 확인 후 부여',
  });
  // M2
  const m2Member = takePool();
  const m2 = newGrant({
    ...manualBase,
    VJ_DGT_RGD_ID: m2Member.ID,
    POINT_TYPE: 'VISIT',
    POINT: 2000,
    GRANT_AT: at(-42, '11:05:00'),
    GRANTED_BY: 'admin',
    PARTNERID: partner2000.PARTNERID,
    VERIFICATE_ID: null,
    BADGEID: null,
    MEMO: '이동부스 행사 현장 QR 미작동 보정',
  });
  // M3 (처음 200 → 300)
  const m3Member = takePool();
  const m3 = newGrant({
    ...manualBase,
    VJ_DGT_RGD_ID: m3Member.ID,
    POINT_TYPE: 'VISIT',
    POINT: 200,
    GRANT_AT: at(-35, '16:40:00'),
    GRANTED_BY: 'operator',
    PARTNERID: gp2.PARTNERID,
    VERIFICATE_ID: null,
    BADGEID: null,
    MEMO: '축제 연계 방문 확인 후 부여',
  });
  const m3Before = snap(m3);
  m3.POINT = 300;
  addLog(
    m3,
    'update',
    at(-34, '10:12:00'),
    'admin',
    '제휴처 행사 포인트(300P) 반영',
    m3Before,
    snap(m3)
  );
  // M4·M5 (같은 회원, M5 삭제)
  const m4Member = takePool();
  newGrant({
    ...manualBase,
    VJ_DGT_RGD_ID: m4Member.ID,
    POINT_TYPE: 'TAMNA',
    POINT: 100,
    GRANT_AT: at(-28, '09:30:00'),
    GRANTED_BY: 'operator',
    PARTNERID: null,
    VERIFICATE_ID: null,
    BADGEID: null,
    MEMO: '탐나는전 적립 배치 누락 보정(결제 1건)',
  });
  const m5 = newGrant({
    ...manualBase,
    VJ_DGT_RGD_ID: m4Member.ID,
    POINT_TYPE: 'TAMNA',
    POINT: 100,
    GRANT_AT: at(-28, '09:31:00'),
    GRANTED_BY: 'operator',
    PARTNERID: null,
    VERIFICATE_ID: null,
    BADGEID: null,
    MEMO: '탐나는전 적립 배치 누락 보정(결제 1건)',
  });
  {
    const before = snap(m5);
    m5.USEYN = 'n';
    addLog(m5, 'delete', at(-27, '15:00:00'), 'admin', '같은 결제 건 중복 부여 확인', before, snap(m5));
  }
  // M6 — '제주 탐험가 (10회)' 배지 획득 이력이 없는 회원
  const m6Member = takePool(
    (m) =>
      !acquires.some(
        (a) => a.VJ_DGT_RGD_ID === m.ID && a.BADGEID === explorerBadge.BADGEID
      )
  );
  newGrant({
    ...manualBase,
    VJ_DGT_RGD_ID: m6Member.ID,
    POINT_TYPE: 'BADGE',
    POINT: explorerBadge.REWARDPOINT,
    GRANT_AT: at(-21, '13:15:00'),
    GRANTED_BY: 'admin',
    PARTNERID: null,
    VERIFICATE_ID: null,
    BADGEID: explorerBadge.BADGEID,
    MEMO: '배지 보상 포인트 지급 누락 보정',
  });
  // M7 — 고향사랑 신청이 하나도 없는 회원
  const m7Member = takePool((m) => !aprvReqs.some((r) => r.VJ_DGT_RGD_ID === m.ID));
  newGrant({
    ...manualBase,
    VJ_DGT_RGD_ID: m7Member.ID,
    POINT_TYPE: 'HOMETOWN',
    POINT: 2000,
    GRANT_AT: at(-14, '10:00:00'),
    GRANTED_BY: 'operator',
    PARTNERID: null,
    VERIFICATE_ID: null,
    BADGEID: null,
    MEMO: '현장 접수(서류 확인) 고향사랑 기부 참여',
  });
  // M8 — 승인(APRV) 신청이 있는 회원 중 APRV_ACT_DTM이 가장 이른 신청의 회원
  const earliestAprv = aprvReqs
    .filter((r) => r.APRV_STS === 'APRV' && r.APRV_ACT_DTM)
    .sort((a, b) =>
      (a.APRV_ACT_DTM as string) < (b.APRV_ACT_DTM as string)
        ? -1
        : (a.APRV_ACT_DTM as string) > (b.APRV_ACT_DTM as string)
          ? 1
          : 0
    )[0];
  const m8 = newGrant({
    ...manualBase,
    VJ_DGT_RGD_ID: earliestAprv.VJ_DGT_RGD_ID,
    POINT_TYPE: 'HOMETOWN',
    POINT: 2000,
    GRANT_AT: at(-7, '17:20:00'),
    GRANTED_BY: 'operator',
    PARTNERID: null,
    VERIFICATE_ID: null,
    BADGEID: null,
    MEMO: '고향사랑 기부 참여 포인트 부여',
  });
  {
    const before = snap(m8);
    m8.USEYN = 'n';
    addLog(
      m8,
      'delete',
      at(-6, '09:10:00'),
      'admin',
      `신청 승인(${earliestAprv.APRV_REQ_ID}) 건과 중복 부여`,
      before,
      snap(m8)
    );
  }
  // M9 (삭제, 연결 인증 이력 무효)
  const m9Member = takePool();
  const m9 = newGrant({
    ...manualBase,
    VJ_DGT_RGD_ID: m9Member.ID,
    POINT_TYPE: 'VISIT',
    POINT: 200,
    GRANT_AT: at(-20, '15:10:00'),
    GRANTED_BY: 'operator',
    PARTNERID: gp3.PARTNERID,
    VERIFICATE_ID: null,
    BADGEID: null,
    MEMO: 'QR 미작동 민원 — 방문 확인 후 부여',
  });
  {
    const before = snap(m9);
    m9.USEYN = 'n';
    addLog(
      m9,
      'delete',
      at(-19, '11:30:00'),
      'admin',
      '같은 날 앱 인증 기록이 확인되어 중복 부여 취소',
      before,
      snap(m9)
    );
  }

  // A1 — 자동 방문인증 수정 (500 → 200)
  if (a1Target) {
    const before = snap(a1Target);
    a1Target.POINT = 200;
    addLog(
      a1Target,
      'update',
      at(-10, '11:00:00'),
      'admin',
      '제휴처 인증 포인트 설정 오류(200P) 정정',
      before,
      snap(a1Target)
    );
  }
  // A2 — 자동 방문인증 삭제
  if (a2Target) {
    const before = snap(a2Target);
    a2Target.USEYN = 'n';
    addLog(
      a2Target,
      'delete',
      at(-3, '16:30:00'),
      'operator',
      '같은 날 같은 제휴처 반복 인증(부정 인증) 확인',
      before,
      snap(a2Target)
    );
  }

  // 로그는 표 순서(M3, M5, M8, M9, A1, A2)대로 만들어졌다(addLog 호출 순서와 같다).

  // 관리자 등록 인증 이력 4건 — M1·M2·M3·M9 순서로 같은 난수에서 ID를 뽑아 배열 끝에 붙인다
  const usedVerifIds = new Set(verifications.map((v) => v.ID));
  const newVerifId = (): string => {
    let id = hexStr(rng, 32, false);
    while (usedVerifIds.has(id)) id = hexStr(rng, 32, false);
    usedVerifIds.add(id);
    return id;
  };
  for (const g of [m1, m2, m3, m9]) {
    const id = newVerifId();
    const deleted = g.USEYN === 'n';
    // 인증 이력의 수정 시각: M3 = 원장 수정 시각, M9 = 삭제 시각, 그 밖은 CREATED
    const lastLog = [...logs].reverse().find((l) => l.GRANTID === g.GRANTID);
    verifications.push({
      ID: id,
      STORECODE: null,
      VJ_DGT_RGD_ID: g.VJ_DGT_RGD_ID,
      PARTNERID: g.PARTNERID,
      JEJULOVEPOINT: g.POINT,
      REG_TYPE: 'admin',
      USEYN: deleted ? 'N' : 'Y',
      CREATED: g.GRANT_AT,
      CHANGED: lastLog ? lastLog.CREATED : g.GRANT_AT,
    });
    g.VERIFICATE_ID = id;
  }

  // ⑥ 가입 서약 [D-43] — 난수 없음. ①~⑤ 뒤에 붙이므로 기존 GRANTID(PNT00000001~PNT00001500)는 그대로다.
  // 누락 예시 회원 N1·N2·N3 = 보유 내국인 중 CREATED가 D0-3일 00:00:00보다 이른 회원을 CREATED 내림차순(같으면 ID 오름차순)으로 앞 3명
  const pledgeCutoff = `${dayStr(d0, -3)} 00:00:00`;
  const [n1, n2, n3] = members
    .filter((m) => m.FRGN_YN === 'N' && !m.WITHDRAWN_AT && m.CREATED < pledgeCutoff)
    .sort((a, b) =>
      a.CREATED !== b.CREATED ? (a.CREATED < b.CREATED ? 1 : -1) : a.ID < b.ID ? -1 : 1
    );
  if (!n1 || !n2 || !n3) throw new Error('포인트 부여내역 시드: 가입 서약 누락 예시 회원이 부족합니다.');
  const pledgeBase = {
    POINT_TYPE: 'PLEDGE' as const,
    POINT: 100,
    PARTNERID: null,
    VERIFICATE_ID: null,
    APRV_REQ_ID: null,
    BADGEID: null,
    ACQUIREID: null,
    USEYN: 'y' as const,
  };
  // 자동 333건: 회원 배열 순서대로 N1·N2·N3을 뺀 모든 회원(탈퇴 회원 포함)
  for (const m of members) {
    if (m.ID === n1.ID || m.ID === n2.ID || m.ID === n3.ID) continue;
    newGrant({
      ...pledgeBase,
      VJ_DGT_RGD_ID: m.ID,
      GRANT_METHOD: 'auto',
      GRANT_AT: m.CREATED,
      GRANTED_BY: null,
      MEMO: null,
    });
  }
  // 관리자 부여 1건: N1 — 가입 다음 날 10:00:00, 누락 보정
  newGrant({
    ...pledgeBase,
    VJ_DGT_RGD_ID: n1.ID,
    GRANT_METHOD: 'manual',
    GRANT_AT: `${dayjs(n1.CREATED.slice(0, 10)).add(1, 'day').format('YYYY-MM-DD')} 10:00:00`,
    GRANTED_BY: 'operator',
    MEMO: '가입 서약 포인트 자동 부여 누락 보정(앱 오류 확인)',
  });

  return { NWD_POINT_GRANT: grants, NWD_POINT_GRANT_LOG: logs };
}
