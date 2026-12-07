import { useAuthStore } from '../app/authStore';
import { getPerm } from '../app/permission';
import {
  findActivePledgeGrant,
  isValidPoint,
  TAMNA_YEAR_LIMIT,
  tamnaCountThisYear,
} from '../lib/pointRules';
import { nowStr } from '../lib/format';
import { isWithdrawn } from '../lib/memberDisplay';
import { useDb } from './db';
import type {
  NwdPointGrant,
  NwdPointGrantLog,
  PointGrantSnapshot,
  PointType,
  VjDgtRgdIdAprvReq,
  VjDgtRgdIdVerificate,
} from './types';

/**
 * 포인트 부여내역(원장) 저장 함수 (기획서 6.21절, 1.12절 Q-PNT-01~10, T38)
 * - 회원 JEJULOVEPOINT는 이 파일의 recalcMemberPoint로만 바꾼다(더하기·빼기 금지, 항상 원장 정상 내역 합으로 다시 계산).
 * - 회원 VERIFYCNT·LVL은 recalcMemberVerify로만 바꾼다(Q-PNT-02).
 * - 인증 이력을 만들거나 무효로 하는 곳은 grantPoint·deleteGrant(관리자 부여 방문인증)뿐이다.
 */

const MENU_ID = 'pointHistory';

function currentAdminId(): string | null {
  return useAuthStore.getState().session?.ADMIN_ID ?? null;
}

/** 32자리 소문자 16진수(crypto.getRandomValues), 기존 인증 ID와 겹치면 다시 만든다 */
function newVerificateId(existing: Set<string>): string {
  for (;;) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    const id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    if (!existing.has(id)) return id;
  }
}

/** 그 회원의 정상(USEYN 'y') 내역 POINT 합 */
export function sumMemberPoint(
  grants: readonly NwdPointGrant[],
  memberId: string
): number {
  let sum = 0;
  for (const g of grants) {
    if (g.VJ_DGT_RGD_ID === memberId && g.USEYN === 'y') sum += g.POINT;
  }
  return sum;
}

/**
 * 회원 제주사랑포인트 다시 계산: 정상 내역 POINT 합이 지금 값과 다르면 update. 같으면 아무것도 하지 않는다.
 * 돌려주는 값은 다시 계산한 합계.
 */
export function recalcMemberPoint(memberId: string): number {
  const db = useDb.getState();
  const sum = sumMemberPoint(db.tables.NWD_POINT_GRANT, memberId);
  const member = db.tables.VJ_DGT_RGD_ID.find((m) => m.ID === memberId);
  if (member && member.JEJULOVEPOINT !== sum) {
    db.update('VJ_DGT_RGD_ID', memberId, { JEJULOVEPOINT: sum });
  }
  return sum;
}

/** 레벨 규칙(A-09): min(10, floor(인증회차 / 3)) */
export function levelOf(verifyCnt: number): number {
  return Math.min(10, Math.floor(verifyCnt / 3));
}

/**
 * 회원 인증회차·레벨 다시 계산 [Q-PNT-02]: VERIFYCNT = 정상(USEYN 'Y') 인증 이력 수, LVL = levelOf.
 * 둘 중 하나라도 지금 값과 다르면 update. 같으면 아무것도 하지 않는다. 돌려주는 값은 다시 센 인증회차.
 */
export function recalcMemberVerify(memberId: string): number {
  const db = useDb.getState();
  let cnt = 0;
  for (const v of db.tables.VJ_DGT_RGD_ID_VERIFICATE) {
    if (v.VJ_DGT_RGD_ID === memberId && v.USEYN === 'Y') cnt += 1;
  }
  const lvl = levelOf(cnt);
  const member = db.tables.VJ_DGT_RGD_ID.find((m) => m.ID === memberId);
  if (member && (member.VERIFYCNT !== cnt || member.LVL !== lvl)) {
    db.update('VJ_DGT_RGD_ID', memberId, { VERIFYCNT: cnt, LVL: lvl });
  }
  return cnt;
}

// ───────── 관리자 부여 ─────────

export type GrantInput = {
  memberId: string;
  type: PointType;
  point: number;
  partnerId?: string | null;
  badgeId?: string | null;
  memo: string;
};

export type GrantFailReason =
  | 'permission'
  | 'member'
  | 'withdrawn'
  | 'point'
  | 'target'
  | 'badgeDup'
  | 'tamnaLimit'
  | 'pledgeDup';

export type GrantResult =
  | { ok: true; grant: NwdPointGrant; memberPoint: number; verifyCnt: number | null }
  | { ok: false; reason: GrantFailReason; grantId?: string };

export function grantPoint(input: GrantInput): GrantResult {
  const actorId = currentAdminId();
  if (!getPerm(actorId, MENU_ID).update || !actorId) {
    return { ok: false, reason: 'permission' };
  }
  const db = useDb.getState();
  const member = db.tables.VJ_DGT_RGD_ID.find((m) => m.ID === input.memberId);
  if (!member) return { ok: false, reason: 'member' };
  if (isWithdrawn(member)) return { ok: false, reason: 'withdrawn' };
  if (!isValidPoint(input.point)) return { ok: false, reason: 'point' };

  const type = input.type;
  const partnerId = type === 'VISIT' ? (input.partnerId ?? null) : null;
  const badgeId = type === 'BADGE' ? (input.badgeId ?? null) : null;

  if (type === 'VISIT') {
    if (!partnerId || !db.tables.VJ_DGT_PARTNERS.some((p) => p.PARTNERID === partnerId)) {
      return { ok: false, reason: 'target' };
    }
  }
  if (type === 'BADGE') {
    if (!badgeId || !db.tables.VJ_DGT_BADGE_POLICY.some((b) => b.BADGEID === badgeId)) {
      return { ok: false, reason: 'target' };
    }
    const dup = db.tables.NWD_POINT_GRANT.find(
      (g) =>
        g.USEYN === 'y' &&
        g.POINT_TYPE === 'BADGE' &&
        g.VJ_DGT_RGD_ID === member.ID &&
        g.BADGEID === badgeId
    );
    if (dup) return { ok: false, reason: 'badgeDup', grantId: dup.GRANTID };
  }
  if (type === 'TAMNA') {
    if (tamnaCountThisYear(db.tables.NWD_POINT_GRANT, member.ID) >= TAMNA_YEAR_LIMIT) {
      return { ok: false, reason: 'tamnaLimit' };
    }
  }

  if (type === 'PLEDGE') {
    // [D-43] 가입 서약은 회원당 1회: 정상 내역이 있으면 저장하지 않는다(삭제분만 있으면 허용)
    const dup = findActivePledgeGrant(db.tables.NWD_POINT_GRANT, member.ID);
    if (dup) return { ok: false, reason: 'pledgeDup', grantId: dup.GRANTID };
  }

  let grantAt = nowStr();
  let verificateId: string | null = null;

  if (type === 'VISIT') {
    // [Q-PNT-02] 먼저 인증 이력 1건('관리자 등록'): CREATED = CHANGED = 아래 GRANT_AT
    const verifIds = new Set(db.tables.VJ_DGT_RGD_ID_VERIFICATE.map((v) => v.ID));
    const verifRow = db.insert('VJ_DGT_RGD_ID_VERIFICATE', {
      ID: newVerificateId(verifIds),
      STORECODE: null,
      VJ_DGT_RGD_ID: member.ID,
      PARTNERID: partnerId,
      JEJULOVEPOINT: input.point,
      REG_TYPE: 'admin',
      USEYN: 'Y',
    } as Omit<VjDgtRgdIdVerificate, 'CREATED' | 'CHANGED'>);
    verificateId = verifRow.ID;
    grantAt = verifRow.CREATED;
  }

  const grant = db.insert('NWD_POINT_GRANT', {
    GRANTID: db.nextId('PNT', 8),
    VJ_DGT_RGD_ID: member.ID,
    POINT_TYPE: type,
    POINT: input.point,
    GRANT_METHOD: 'manual',
    GRANT_AT: grantAt,
    GRANTED_BY: actorId,
    PARTNERID: partnerId,
    VERIFICATE_ID: verificateId,
    APRV_REQ_ID: null,
    BADGEID: badgeId,
    ACQUIREID: null,
    MEMO: input.memo.trim() ? input.memo.trim() : null,
    USEYN: 'y',
  } as Omit<NwdPointGrant, 'OWNER' | 'CREATED' | 'MODIFIER' | 'CHANGED'>);

  const memberPoint = recalcMemberPoint(member.ID);
  const verifyCnt = type === 'VISIT' ? recalcMemberVerify(member.ID) : null;
  return { ok: true, grant, memberPoint, verifyCnt };
}

// ───────── 수정 ─────────

export type GrantPatch = {
  POINT?: number;
  MEMO?: string | null;
  PARTNERID?: string | null;
  BADGEID?: string | null;
};

export type UpdateResult =
  | { ok: true; before: number; after: number }
  | {
      ok: false;
      reason:
        | 'nochange'
        | 'deleted'
        | 'notfound'
        | 'permission'
        | 'withdrawn'
        | 'point'
        | 'target'
        | 'badgeDup'
        | 'reason';
      grantId?: string;
    };

function snapshotOf(g: NwdPointGrant): PointGrantSnapshot {
  return {
    POINT: g.POINT,
    PARTNERID: g.PARTNERID,
    BADGEID: g.BADGEID,
    MEMO: g.MEMO,
    USEYN: g.USEYN,
  };
}

function normMemo(memo: string | null | undefined): string | null {
  const t = (memo ?? '').trim();
  return t ? t : null;
}

export function updateGrant(
  grantId: string,
  patch: GrantPatch,
  reason: string
): UpdateResult {
  const actorId = currentAdminId();
  if (!getPerm(actorId, MENU_ID).update || !actorId) {
    return { ok: false, reason: 'permission' };
  }
  const db = useDb.getState();
  // 저장 직전에 원장을 다시 읽는다
  const grant = db.tables.NWD_POINT_GRANT.find((g) => g.GRANTID === grantId);
  if (!grant) return { ok: false, reason: 'notfound' };
  if (grant.USEYN !== 'y') return { ok: false, reason: 'deleted' };
  const member = db.tables.VJ_DGT_RGD_ID.find((m) => m.ID === grant.VJ_DGT_RGD_ID);
  if (!member || isWithdrawn(member)) return { ok: false, reason: 'withdrawn' };
  if (!reason.trim()) return { ok: false, reason: 'reason' };

  const isManual = grant.GRANT_METHOD === 'manual';
  const nextPoint = patch.POINT !== undefined ? patch.POINT : grant.POINT;
  if (!isValidPoint(nextPoint)) return { ok: false, reason: 'point' };
  const nextMemo = patch.MEMO !== undefined ? normMemo(patch.MEMO) : grant.MEMO;

  let nextPartner = grant.PARTNERID;
  if (patch.PARTNERID !== undefined && isManual && grant.POINT_TYPE === 'VISIT') {
    nextPartner = patch.PARTNERID;
    if (
      !nextPartner ||
      !db.tables.VJ_DGT_PARTNERS.some((p) => p.PARTNERID === nextPartner)
    ) {
      return { ok: false, reason: 'target' };
    }
  }
  let nextBadge = grant.BADGEID;
  if (patch.BADGEID !== undefined && isManual && grant.POINT_TYPE === 'BADGE') {
    nextBadge = patch.BADGEID;
    if (!nextBadge || !db.tables.VJ_DGT_BADGE_POLICY.some((b) => b.BADGEID === nextBadge)) {
      return { ok: false, reason: 'target' };
    }
    const dup = db.tables.NWD_POINT_GRANT.find(
      (g) =>
        g.GRANTID !== grant.GRANTID &&
        g.USEYN === 'y' &&
        g.POINT_TYPE === 'BADGE' &&
        g.VJ_DGT_RGD_ID === grant.VJ_DGT_RGD_ID &&
        g.BADGEID === nextBadge
    );
    if (dup) return { ok: false, reason: 'badgeDup', grantId: dup.GRANTID };
  }

  const before = snapshotOf(grant);
  const after: PointGrantSnapshot = {
    POINT: nextPoint,
    PARTNERID: nextPartner,
    BADGEID: nextBadge,
    MEMO: nextMemo,
    USEYN: grant.USEYN,
  };
  const changed =
    before.POINT !== after.POINT ||
    before.PARTNERID !== after.PARTNERID ||
    before.BADGEID !== after.BADGEID ||
    before.MEMO !== after.MEMO;
  if (!changed) return { ok: false, reason: 'nochange' };

  const now = nowStr();
  db.update('NWD_POINT_GRANT', grant.GRANTID, {
    POINT: after.POINT,
    PARTNERID: after.PARTNERID,
    BADGEID: after.BADGEID,
    MEMO: after.MEMO,
  });
  db.insert('NWD_POINT_GRANT_LOG', {
    LOGID: db.nextId('PGL', 8),
    GRANTID: grant.GRANTID,
    ACTION: 'update',
    BEFORE: before,
    AFTER: after,
    REASON: reason.trim(),
    ADMIN_ID: actorId,
    CREATED: now,
  } as NwdPointGrantLog);

  // [Q-PNT-02] 관리자 부여 방문인증은 연결된 관리자 등록 인증 이력도 같은 값으로. 자동 내역은 인증 이력을 건드리지 않는다.
  if (
    isManual &&
    grant.POINT_TYPE === 'VISIT' &&
    grant.VERIFICATE_ID &&
    (before.POINT !== after.POINT || before.PARTNERID !== after.PARTNERID)
  ) {
    const verif = db.tables.VJ_DGT_RGD_ID_VERIFICATE.find(
      (v) => v.ID === grant.VERIFICATE_ID && v.REG_TYPE === 'admin'
    );
    if (verif) {
      db.update('VJ_DGT_RGD_ID_VERIFICATE', verif.ID, {
        JEJULOVEPOINT: after.POINT,
        PARTNERID: after.PARTNERID,
      });
    }
  }

  const beforeMemberPoint = member.JEJULOVEPOINT;
  const afterMemberPoint = recalcMemberPoint(member.ID);
  return { ok: true, before: beforeMemberPoint, after: afterMemberPoint };
}

// ───────── 삭제 ─────────

export type DeleteResult =
  | { ok: true; before: number; after: number }
  | {
      ok: false;
      reason: 'deleted' | 'notfound' | 'permission' | 'withdrawn' | 'reason';
    };

export function deleteGrant(grantId: string, reason: string): DeleteResult {
  const actorId = currentAdminId();
  if (!getPerm(actorId, MENU_ID).update || !actorId) {
    return { ok: false, reason: 'permission' };
  }
  const db = useDb.getState();
  const grant = db.tables.NWD_POINT_GRANT.find((g) => g.GRANTID === grantId);
  if (!grant) return { ok: false, reason: 'notfound' };
  if (grant.USEYN !== 'y') return { ok: false, reason: 'deleted' };
  const member = db.tables.VJ_DGT_RGD_ID.find((m) => m.ID === grant.VJ_DGT_RGD_ID);
  if (!member || isWithdrawn(member)) return { ok: false, reason: 'withdrawn' };
  if (!reason.trim()) return { ok: false, reason: 'reason' };

  const before = snapshotOf(grant);
  const after: PointGrantSnapshot = { ...before, USEYN: 'n' };
  const now = nowStr();

  db.update('NWD_POINT_GRANT', grant.GRANTID, { USEYN: 'n' });
  db.insert('NWD_POINT_GRANT_LOG', {
    LOGID: db.nextId('PGL', 8),
    GRANTID: grant.GRANTID,
    ACTION: 'delete',
    BEFORE: before,
    AFTER: after,
    REASON: reason.trim(),
    ADMIN_ID: actorId,
    CREATED: now,
  } as NwdPointGrantLog);

  let verifyChanged = false;
  // [Q-PNT-02] 관리자 부여 방문인증이면 연결된 관리자 등록 인증 이력을 무효(USEYN 'N')로. 앱 인증은 그대로.
  if (
    grant.GRANT_METHOD === 'manual' &&
    grant.POINT_TYPE === 'VISIT' &&
    grant.VERIFICATE_ID
  ) {
    const verif = db.tables.VJ_DGT_RGD_ID_VERIFICATE.find(
      (v) => v.ID === grant.VERIFICATE_ID && v.REG_TYPE === 'admin'
    );
    if (verif) {
      db.update('VJ_DGT_RGD_ID_VERIFICATE', verif.ID, { USEYN: 'N' });
      verifyChanged = true;
    }
  }
  if (verifyChanged) recalcMemberVerify(member.ID);

  const beforeMemberPoint = member.JEJULOVEPOINT;
  const afterMemberPoint = recalcMemberPoint(member.ID);
  return { ok: true, before: beforeMemberPoint, after: afterMemberPoint };
}

// ───────── MEM-03 승인 ─────────

/**
 * MEM-03 승인용: 그 신청 ID로 된 원장 내역이 이미 있으면 넣지 않는다(U-12).
 * 없으면 '신청 승인' 내역 1건을 넣고 다시 계산한다. 넣었으면 그 내역, 아니면 null.
 */
export function addApprovalGrant(
  req: VjDgtRgdIdAprvReq,
  actorId: string,
  actDtm: string
): NwdPointGrant | null {
  const db = useDb.getState();
  const exists = db.tables.NWD_POINT_GRANT.some((g) => g.APRV_REQ_ID === req.APRV_REQ_ID);
  let grant: NwdPointGrant | null = null;
  if (!exists) {
    grant = db.insert('NWD_POINT_GRANT', {
      GRANTID: db.nextId('PNT', 8),
      VJ_DGT_RGD_ID: req.VJ_DGT_RGD_ID,
      POINT_TYPE: 'HOMETOWN',
      POINT: req.APRV_REQ_PNT,
      GRANT_METHOD: 'approval',
      GRANT_AT: actDtm,
      GRANTED_BY: actorId,
      PARTNERID: null,
      VERIFICATE_ID: null,
      APRV_REQ_ID: req.APRV_REQ_ID,
      BADGEID: null,
      ACQUIREID: null,
      MEMO: null,
      USEYN: 'y',
    } as Omit<NwdPointGrant, 'OWNER' | 'CREATED' | 'MODIFIER' | 'CHANGED'>);
  }
  recalcMemberPoint(req.VJ_DGT_RGD_ID);
  return grant;
}
