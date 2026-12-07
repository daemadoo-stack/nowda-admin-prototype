import { CloseOutlined } from '@ant-design/icons';
import { Button, InputNumber, Modal, Radio, Select, Table } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePerm } from '../../app/permission';
import { confirmUnsaved, getMessageApi, getModalApi } from '../../app/unsaved';
import { byteLength, ByteLimitInput } from '../../components/ByteLimitInput';
import { FormFooter } from '../../components/FormFooter';
import { PartnerNameText } from '../../components/PartnerNameText';
import { PartnerSearchModal } from '../../components/PartnerSearchModal';
import { RecordIdRow } from '../../components/RecordIdRow';
import { SaveButton, useSaveState } from '../../components/SaveButton';
import { useDb } from '../../data/db';
import { deleteGrant, grantPoint, updateGrant } from '../../data/pointLedger';
import {
  activeCodes,
  buildContentsMap,
  codeName,
  partnerDisplayName,
} from '../../data/selectors';
import type {
  NwdPointGrant,
  NwdPointGrantLog,
  PointType,
  VjDgtPartner,
  VjDgtRgdId,
} from '../../data/types';
import { fmtDateTime, fmtNumber, fmtPoint } from '../../lib/format';
import { maskName } from '../../lib/masking';
import { isWithdrawn, memberCells } from '../../lib/memberDisplay';
import {
  defaultPoint,
  GRANT_METHOD_LABEL,
  HOMETOWN_POINT,
  PLEDGE_POINT,
  findActivePledgeGrant,
  isValidPoint,
  POINT_MAX,
  POINT_MIN,
  TAMNA_POINT,
  TAMNA_YEAR_LIMIT,
  tamnaCountThisYear,
} from '../../lib/pointRules';
import { MemberPickModal } from './MemberPickModal';

export type PointGrantModalProps = {
  open: boolean;
  /** null = 부여 모드, 값이 있으면 그 내역(수정 또는 보기 모드) */
  grantId: string | null;
  onClose: () => void;
  onDirtyChange?: (dirty: boolean) => void;
};

type Mode = 'create' | 'edit' | 'view';
type FieldKey = 'member' | 'type' | 'partner' | 'badge' | 'point' | 'tamna' | 'pledge' | 'memo' | 'reason';
type Errors = Partial<Record<FieldKey, string>>;

const FIELD_ORDER: FieldKey[] = ['member', 'type', 'partner', 'badge', 'point', 'tamna', 'pledge', 'memo', 'reason'];
const MEMO_MAX_BYTES = 500;
const REASON_MAX_BYTES = 300;

const POINT_GUIDE: Record<PointType, string> = {
  VISIT: "제휴처의 '인증 시 부여 포인트'를 채웠습니다. 고칠 수 있습니다.",
  TAMNA: `건당 ${TAMNA_POINT}P입니다.`,
  BADGE: "배지의 '획득 보상 포인트'를 채웠습니다. 고칠 수 있습니다.",
  HOMETOWN: `고향사랑 기부 참여 포인트 ${fmtNumber(HOMETOWN_POINT)}P입니다.`,
  PLEDGE: `가입 서약 포인트 ${fmtNumber(PLEDGE_POINT)}P입니다(회원당 1회).`,
};

function pledgeDupText(grantId: string): string {
  return `이미 가입 서약 포인트를 받은 회원입니다(부여 내역 ${grantId}).`;
}

function fieldId(key: FieldKey): string {
  return `pg-row-${key}`;
}

function focusField(key: FieldKey): void {
  const row = document.getElementById(fieldId(key));
  if (!row) return;
  row.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const target = row.querySelector<HTMLElement>('input, textarea, button');
  target?.focus({ preventScroll: true });
}

type FormRowProps = {
  id: FieldKey;
  label: string;
  required?: boolean;
  error?: string;
  children: ReactNode;
  hint?: ReactNode;
};

function FormRow({ id, label, required, error, children, hint }: FormRowProps) {
  return (
    <div className="pg-row" id={fieldId(id)}>
      <div className={`pg-label${required ? ' is-required' : ''}`}>{label}</div>
      <div className="pg-control">
        {children}
        {hint && <div className="pg-hint">{hint}</div>}
        {error && (
          <div className="pg-error" role="alert">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}

function PlainRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="pg-row">
      <div className="pg-label">{label}</div>
      <div className="pg-control">{children}</div>
    </div>
  );
}

type BodyProps = PointGrantModalProps;

function PointGrantBody({ open, grantId, onClose, onDirtyChange }: BodyProps) {
  const perm = usePerm();
  const tables = useDb((s) => s.tables);
  const grants = tables.NWD_POINT_GRANT;

  const grant: NwdPointGrant | undefined = grantId
    ? grants.find((g) => g.GRANTID === grantId)
    : undefined;
  const grantMember = grant
    ? tables.VJ_DGT_RGD_ID.find((m) => m.ID === grant.VJ_DGT_RGD_ID)
    : undefined;

  // 모드는 팝업을 연 시점 값으로 고정한다(저장·삭제 뒤 닫히는 동안 모드가 바뀌어 보이지 않게)
  const [mode] = useState<Mode>(() => {
    if (!grantId) return 'create';
    return perm.update && grant?.USEYN === 'y' && !isWithdrawn(grantMember) ? 'edit' : 'view';
  });
  const isManual = grant?.GRANT_METHOD === 'manual';

  // ───────── 폼 값 ─────────
  const [memberId, setMemberId] = useState<string | null>(grant?.VJ_DGT_RGD_ID ?? null);
  const [pointType, setPointType] = useState<PointType | null>(grant?.POINT_TYPE ?? null);
  const [partnerId, setPartnerId] = useState<string | null>(grant?.PARTNERID ?? null);
  const [badgeId, setBadgeId] = useState<string | null>(grant?.BADGEID ?? null);
  const [point, setPoint] = useState<number | null>(grant?.POINT ?? null);
  const [memo, setMemo] = useState<string>(grant?.MEMO ?? '');
  const [reason, setReason] = useState<string>('');
  const [errors, setErrors] = useState<Errors>({});

  const [initial] = useState(() => ({
    partnerId: grant?.PARTNERID ?? null,
    badgeId: grant?.BADGEID ?? null,
    point: grant?.POINT ?? null,
    memo: grant?.MEMO ?? '',
  }));

  const { state: saveState, setInvalid, reset: resetSaveState } = useSaveState();
  const [memberPickOpen, setMemberPickOpen] = useState(false);
  const [partnerPickOpen, setPartnerPickOpen] = useState(false);
  const closeConfirmingRef = useRef(false);

  const contentsMap = useMemo(
    () => buildContentsMap(tables.MOCK_VJ_CONTENTS),
    [tables.MOCK_VJ_CONTENTS]
  );

  const member: VjDgtRgdId | undefined = memberId
    ? tables.VJ_DGT_RGD_ID.find((m) => m.ID === memberId)
    : undefined;
  const partner: VjDgtPartner | undefined = partnerId
    ? tables.VJ_DGT_PARTNERS.find((p) => p.PARTNERID === partnerId)
    : undefined;
  const badge = badgeId ? tables.VJ_DGT_BADGE_POLICY.find((b) => b.BADGEID === badgeId) : undefined;

  const typeCodes = useMemo(
    () => activeCodes({ NWD_CODE_GROUP: tables.NWD_CODE_GROUP, NWD_CODE: tables.NWD_CODE }, 'pointType'),
    [tables.NWD_CODE_GROUP, tables.NWD_CODE]
  );
  const typeName = (t: string | null): string =>
    t ? codeName({ NWD_CODE: tables.NWD_CODE }, 'pointType', t) : '';

  const badgeOptions = useMemo(() => {
    const list = tables.VJ_DGT_BADGE_POLICY.filter(
      (b) => b.USEYN === 'y' || (mode !== 'create' && b.BADGEID === grant?.BADGEID)
    ).sort((a, b) => {
      if (a.CREATED !== b.CREATED) return a.CREATED < b.CREATED ? 1 : -1;
      return b.BADGEID.localeCompare(a.BADGEID);
    });
    return list.map((b) => ({
      value: b.BADGEID,
      label: `${b.BADGE_NAME_KR} (보상 ${fmtNumber(b.REWARDPOINT)}P)`,
    }));
  }, [tables.VJ_DGT_BADGE_POLICY, mode, grant?.BADGEID]);

  const logsOfGrant = useMemo<NwdPointGrantLog[]>(() => {
    if (!grantId) return [];
    return tables.NWD_POINT_GRANT_LOG.filter((l) => l.GRANTID === grantId).sort((a, b) => {
      if (a.CREATED !== b.CREATED) return a.CREATED < b.CREATED ? 1 : -1;
      return b.LOGID.localeCompare(a.LOGID);
    });
  }, [tables.NWD_POINT_GRANT_LOG, grantId]);

  // ───────── 변경 여부(저장하지 않은 입력) ─────────
  const memoChanged = memo !== initial.memo;
  const isDirty =
    open &&
    (mode === 'create'
      ? memberId !== null ||
        pointType !== null ||
        partnerId !== null ||
        badgeId !== null ||
        point !== null ||
        memo.trim() !== ''
      : mode === 'edit'
        ? point !== initial.point ||
          memoChanged ||
          partnerId !== initial.partnerId ||
          badgeId !== initial.badgeId ||
          reason.trim() !== ''
        : false);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  // ───────── 입력 변경 도우미 ─────────
  const clearError = (...keys: FieldKey[]) => {
    setErrors((prev) => {
      if (!keys.some((k) => prev[k])) return prev;
      const next = { ...prev };
      for (const k of keys) delete next[k];
      return next;
    });
    resetSaveState();
  };

  const handleSelectMember = (m: VjDgtRgdId) => {
    setMemberId(m.ID);
    clearError('member', 'tamna', 'badge', 'pledge');
  };

  const handleSelectType = (t: PointType) => {
    setPointType(t);
    setPartnerId(null);
    setBadgeId(null);
    setPoint(defaultPoint(t, {}));
    clearError('type', 'partner', 'badge', 'point', 'tamna', 'pledge');
  };

  const handleSelectPartner = (p: VjDgtPartner) => {
    setPartnerId(p.PARTNERID);
    // 부여 모드 또는 관리자 부여 내역의 제휴처를 바꿀 때 그 제휴처의 기본 포인트로 다시 채운다(0이면 빈칸)
    setPoint(defaultPoint('VISIT', { partner: p }));
    clearError('partner', 'point');
  };

  const handleSelectBadge = (id: string) => {
    setBadgeId(id);
    const b = tables.VJ_DGT_BADGE_POLICY.find((x) => x.BADGEID === id);
    setPoint(defaultPoint('BADGE', { badge: b }));
    clearError('badge', 'point');
  };

  const handlePointKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // 숫자 외 글자 입력을 막는다(붙여 넣기는 저장 때 형식 오류로 처리)
    if (e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing) return;
    if (e.key.length > 1) return;
    if (!/^[0-9]$/.test(e.key)) e.preventDefault();
  };

  // ───────── 요약 값 ─────────
  const activeType = mode === 'create' ? pointType : (grant?.POINT_TYPE ?? null);
  const memberName = member ? maskName(member.NAME) || '-' : '-';
  const tamnaCount =
    activeType === 'TAMNA' && memberId ? tamnaCountThisYear(grants, memberId) : null;
  // ⑦-1 가입 서약(부여 모드): 그 회원의 정상 가입 서약 내역
  const pledgeExisting =
    mode === 'create' && activeType === 'PLEDGE' && memberId
      ? findActivePledgeGrant(grants, memberId)
      : null;
  const pendCount = memberId
    ? tables.VJ_DGT_RGD_ID_APRV_REQ.filter(
        (r) => r.VJ_DGT_RGD_ID === memberId && r.APRV_STS === 'PEND'
      ).length
    : 0;

  const partnerNameOf = (id: string | null): string => {
    if (!id) return '-';
    const p = tables.VJ_DGT_PARTNERS.find((x) => x.PARTNERID === id);
    return p ? partnerDisplayName(p, contentsMap) : '-';
  };
  const badgeNameOf = (id: string | null): string => {
    if (!id) return '-';
    const b = tables.VJ_DGT_BADGE_POLICY.find((x) => x.BADGEID === id);
    return b ? b.BADGE_NAME_KR : '-';
  };
  const adminLabel = (id: string): string => {
    const a = tables.NWD_ADMIN.find((x) => x.ADMIN_ID === id);
    return a ? `${a.ADMIN_NAME}(${a.ADMIN_ID})` : id;
  };

  const changeText = (log: NwdPointGrantLog): string => {
    if (log.ACTION === 'delete') return `삭제(포인트 ${fmtNumber(log.BEFORE.POINT)}P 회수)`;
    const parts: string[] = [];
    if (log.BEFORE.POINT !== log.AFTER.POINT) {
      parts.push(`포인트 ${fmtNumber(log.BEFORE.POINT)}P → ${fmtNumber(log.AFTER.POINT)}P`);
    }
    if (log.BEFORE.PARTNERID !== log.AFTER.PARTNERID) {
      parts.push(
        `제휴처 ${partnerNameOf(log.BEFORE.PARTNERID)} → ${partnerNameOf(log.AFTER.PARTNERID)}`
      );
    }
    if (log.BEFORE.BADGEID !== log.AFTER.BADGEID) {
      parts.push(`배지 ${badgeNameOf(log.BEFORE.BADGEID)} → ${badgeNameOf(log.AFTER.BADGEID)}`);
    }
    if (log.BEFORE.MEMO !== log.AFTER.MEMO) parts.push('메모 변경');
    return parts.join(' · ') || '-';
  };

  const sourceText = (): string | null => {
    if (!grant) return null;
    if (grant.POINT_TYPE === 'VISIT' && grant.VERIFICATE_ID) {
      if (grant.GRANT_METHOD === 'manual') {
        const verif = tables.VJ_DGT_RGD_ID_VERIFICATE.find((v) => v.ID === grant.VERIFICATE_ID);
        return `관리자 등록 인증 이력 ${grant.VERIFICATE_ID}${verif?.USEYN === 'N' ? ' · 무효' : ''}`;
      }
      return `인증 이력 ${grant.VERIFICATE_ID}`;
    }
    if (grant.POINT_TYPE === 'BADGE' && grant.ACQUIREID) return `배지 획득 ${grant.ACQUIREID}`;
    if (grant.GRANT_METHOD === 'approval' && grant.APRV_REQ_ID) return `신청 ${grant.APRV_REQ_ID}`;
    if (grant.POINT_TYPE === 'TAMNA' && grant.GRANT_METHOD === 'auto') return '탐나는전 적립 배치';
    if (grant.POINT_TYPE === 'PLEDGE' && grant.GRANT_METHOD === 'auto') return '가입 시 자동 부여';
    return null;
  };

  // ───────── 닫기 ─────────
  const handleRequestClose = async () => {
    if (closeConfirmingRef.current) return;
    if (isDirty) {
      closeConfirmingRef.current = true;
      try {
        const ok = await confirmUnsaved('close');
        if (!ok) return;
      } finally {
        closeConfirmingRef.current = false;
      }
    }
    onDirtyChange?.(false);
    onClose();
  };

  const showErrors = (next: Errors) => {
    setErrors(next);
    setInvalid();
    const first = FIELD_ORDER.find((k) => next[k]);
    if (first) window.setTimeout(() => focusField(first), 0);
  };

  const closeAfterDone = () => {
    onDirtyChange?.(false);
    onClose();
  };

  // ───────── 부여 ─────────
  const handleCreateSave = () => {
    const next: Errors = {};
    const db = useDb.getState();
    const liveMember = memberId
      ? db.tables.VJ_DGT_RGD_ID.find((m) => m.ID === memberId)
      : undefined;
    if (!memberId || !liveMember) next.member = '회원을 선택하세요.';
    else if (isWithdrawn(liveMember)) next.member = '탈퇴한 회원에게는 포인트를 부여할 수 없습니다.';

    if (!pointType) next.type = '포인트 종류를 선택하세요.';
    if (pointType === 'VISIT' && !partnerId) next.partner = '제휴처를 선택하세요.';
    if (pointType === 'BADGE') {
      if (!badgeId) {
        next.badge = '배지를 선택하세요.';
      } else if (memberId) {
        const dup = db.tables.NWD_POINT_GRANT.find(
          (g) =>
            g.USEYN === 'y' &&
            g.POINT_TYPE === 'BADGE' &&
            g.VJ_DGT_RGD_ID === memberId &&
            g.BADGEID === badgeId
        );
        if (dup) next.badge = `이미 이 배지의 포인트를 받은 회원입니다(부여 내역 ${dup.GRANTID}).`;
      }
    }
    if (point == null) next.point = '포인트를 입력하세요.';
    else if (!isValidPoint(point)) next.point = '포인트는 1~100,000 정수로 입력하세요.';

    if (pointType === 'PLEDGE' && memberId) {
      const dup = findActivePledgeGrant(db.tables.NWD_POINT_GRANT, memberId);
      if (dup) next.pledge = pledgeDupText(dup.GRANTID);
    }

    if (pointType === 'TAMNA' && memberId) {
      if (tamnaCountThisYear(db.tables.NWD_POINT_GRANT, memberId) >= TAMNA_YEAR_LIMIT) {
        next.tamna = '올해 탐나는전 적립이 20회라 더 부여할 수 없습니다.';
      }
    }

    if (!memo.trim()) next.memo = '부여 사유를 입력하세요.';
    else if (byteLength(memo) > MEMO_MAX_BYTES) {
      next.memo = `부여 사유는 ${MEMO_MAX_BYTES}바이트 이내로 입력하세요.`;
    }

    if (Object.keys(next).length > 0) {
      showErrors(next);
      return;
    }

    const name = maskName(liveMember!.NAME) || '-';
    const isVisit = pointType === 'VISIT';
    let content = `${name} 님에게 ${typeName(pointType)} ${fmtNumber(point)}P를 부여합니다.`;
    if (pointType === 'HOMETOWN' && pendCount >= 1) {
      content += ` 이 회원에게 처리 대기 중인 고향사랑 신청이 ${pendCount}건 있습니다. 신청을 승인하면 포인트가 따로 한 번 더 부여됩니다.`;
    }
    if (isVisit) {
      content += " 회원 인증 이력 1건도 '관리자 등록'으로 함께 남아 인증회차가 1회 늘어납니다.";
    }
    content += ' 저장할까요?';

    getModalApi().confirm({
      title: null,
      icon: null,
      content,
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: () => {
        const result = grantPoint({
          memberId: memberId as string,
          type: pointType as PointType,
          point: point as number,
          partnerId,
          badgeId,
          memo,
        });
        if (!result.ok) {
          if (result.reason === 'withdrawn') {
            showErrors({ member: '탈퇴한 회원에게는 포인트를 부여할 수 없습니다.' });
          } else if (result.reason === 'badgeDup') {
            showErrors({
              badge: `이미 이 배지의 포인트를 받은 회원입니다(부여 내역 ${result.grantId}).`,
            });
          } else if (result.reason === 'pledgeDup') {
            showErrors({ pledge: pledgeDupText(result.grantId ?? '') });
          } else if (result.reason === 'tamnaLimit') {
            showErrors({ tamna: '올해 탐나는전 적립이 20회라 더 부여할 수 없습니다.' });
          } else if (result.reason === 'target') {
            getMessageApi().error('연결할 대상을 찾을 수 없습니다.');
          } else if (result.reason === 'permission') {
            getMessageApi().error('이 작업을 할 권한이 없습니다.');
          } else if (result.reason === 'point') {
            showErrors({ point: '포인트는 1~100,000 정수로 입력하세요.' });
          } else {
            showErrors({ member: '회원을 선택하세요.' });
          }
          return;
        }
        let msg = `포인트를 부여했습니다. ${name} 님의 제주사랑포인트는 ${fmtNumber(result.memberPoint)}P입니다.`;
        if (isVisit && result.verifyCnt != null) msg += ` 인증회차는 ${result.verifyCnt}회입니다.`;
        closeAfterDone();
        getMessageApi().success(msg);
      },
    });
  };

  // ───────── 수정 ─────────
  const handleEditSave = () => {
    if (!grant) return;
    const livePartner = isManual && grant.POINT_TYPE === 'VISIT';
    const liveBadge = isManual && grant.POINT_TYPE === 'BADGE';
    const nextMemo = memo.trim() ? memo.trim() : null;
    const changed =
      point !== grant.POINT ||
      nextMemo !== grant.MEMO ||
      (livePartner && partnerId !== grant.PARTNERID) ||
      (liveBadge && badgeId !== grant.BADGEID);

    // 기획서 6.21: 바뀐 것이 없으면 사유 입력 여부와 관계없이 안내만 하고 끝낸다
    if (!changed) {
      getMessageApi().info('바뀐 내용이 없습니다.');
      return;
    }

    const next: Errors = {};
    if (livePartner && !partnerId) next.partner = '제휴처를 선택하세요.';
    if (liveBadge) {
      if (!badgeId) {
        next.badge = '배지를 선택하세요.';
      } else if (badgeId !== grant.BADGEID && memberId) {
        const dup = grants.find(
          (g) =>
            g.GRANTID !== grant.GRANTID &&
            g.USEYN === 'y' &&
            g.POINT_TYPE === 'BADGE' &&
            g.VJ_DGT_RGD_ID === memberId &&
            g.BADGEID === badgeId
        );
        if (dup) next.badge = `이미 이 배지의 포인트를 받은 회원입니다(부여 내역 ${dup.GRANTID}).`;
      }
    }
    if (point == null) next.point = '포인트를 입력하세요.';
    else if (!isValidPoint(point)) next.point = '포인트는 1~100,000 정수로 입력하세요.';

    if (isManual && !memo.trim()) next.memo = '부여 사유를 입력하세요.';
    else if (byteLength(memo) > MEMO_MAX_BYTES) {
      next.memo = `${isManual ? '부여 사유' : '관리자 메모'}는 ${MEMO_MAX_BYTES}바이트 이내로 입력하세요.`;
    }

    if (!reason.trim()) next.reason = '수정·삭제 사유를 입력하세요.';
    else if (byteLength(reason) > REASON_MAX_BYTES) {
      next.reason = `수정·삭제 사유는 ${REASON_MAX_BYTES}바이트 이내로 입력하세요.`;
    }

    if (Object.keys(next).length > 0) {
      showErrors(next);
      return;
    }

    const pointChanged = point !== grant.POINT;
    let content = '포인트 부여 내역을 수정합니다.';
    if (pointChanged && member) {
      const before = member.JEJULOVEPOINT;
      const after = before - grant.POINT + (point as number);
      content += ` ${memberName} 님의 제주사랑포인트가 ${fmtNumber(before)}P에서 ${fmtNumber(after)}P로 바뀝니다.`;
    }
    content += ' 저장할까요?';

    getModalApi().confirm({
      title: null,
      icon: null,
      content,
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: () => {
        const result = updateGrant(
          grant.GRANTID,
          {
            POINT: point as number,
            MEMO: memo,
            ...(livePartner ? { PARTNERID: partnerId } : {}),
            ...(liveBadge ? { BADGEID: badgeId } : {}),
          },
          reason
        );
        if (!result.ok) {
          if (result.reason === 'deleted') {
            closeAfterDone();
            getMessageApi().warning('이미 삭제된 내역입니다.');
          } else if (result.reason === 'nochange') {
            getMessageApi().info('바뀐 내용이 없습니다.');
          } else if (result.reason === 'badgeDup') {
            showErrors({
              badge: `이미 이 배지의 포인트를 받은 회원입니다(부여 내역 ${result.grantId}).`,
            });
          } else if (result.reason === 'permission') {
            getMessageApi().error('이 작업을 할 권한이 없습니다.');
          } else if (result.reason === 'withdrawn') {
            getMessageApi().error('탈퇴한 회원의 내역은 수정·삭제할 수 없습니다.');
          } else if (result.reason === 'target') {
            getMessageApi().error('연결할 대상을 찾을 수 없습니다.');
          } else {
            getMessageApi().error('저장하지 못했습니다.');
          }
          return;
        }
        closeAfterDone();
        getMessageApi().success('수정했습니다.');
      },
    });
  };

  // ───────── 삭제 ─────────
  const deleteSourceLine = (): string | null => {
    if (!grant) return null;
    if (grant.POINT_TYPE === 'VISIT') {
      return isManual
        ? '관리자 등록으로 남긴 회원 인증 이력도 무효가 되어 인증회차가 1회 줄어듭니다.'
        : '회원 인증 이력은 그대로 남습니다(인증회차·레벨은 바뀌지 않습니다).';
    }
    if (grant.GRANT_METHOD === 'approval') return '고향사랑 신청의 승인 상태는 바뀌지 않습니다.';
    if (grant.POINT_TYPE === 'BADGE' && grant.GRANT_METHOD === 'auto') {
      return '배지 획득 이력은 그대로 남습니다.';
    }
    if (grant.POINT_TYPE === 'TAMNA' && grant.GRANT_METHOD === 'auto') {
      return '탐나는전 적립 배치 기록은 바뀌지 않습니다.';
    }
    if (grant.POINT_TYPE === 'PLEDGE' && grant.GRANT_METHOD === 'auto') {
      return '회원 가입 정보는 바뀌지 않습니다. 삭제한 뒤에는 이 회원에게 가입 서약 포인트를 다시 부여할 수 있습니다.';
    }
    return null;
  };

  const handleDelete = () => {
    if (!grant) return;
    if (!reason.trim()) {
      showErrors({ reason: '수정·삭제 사유를 입력하세요.' });
      return;
    }
    if (byteLength(reason) > REASON_MAX_BYTES) {
      showErrors({ reason: `수정·삭제 사유는 ${REASON_MAX_BYTES}바이트 이내로 입력하세요.` });
      return;
    }
    let content = `이 포인트 부여 내역을 삭제합니다. ${memberName} 님의 제주사랑포인트가 ${fmtNumber(grant.POINT)}P 줄어듭니다.`;
    const line = deleteSourceLine();
    if (line) content += ` ${line}`;
    content += ' 삭제할까요?';

    getModalApi().confirm({
      title: null,
      icon: null,
      content,
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: () => {
        const result = deleteGrant(grant.GRANTID, reason);
        if (!result.ok) {
          if (result.reason === 'deleted') {
            closeAfterDone();
            getMessageApi().warning('이미 삭제된 내역입니다.');
          } else if (result.reason === 'permission') {
            getMessageApi().error('이 작업을 할 권한이 없습니다.');
          } else if (result.reason === 'withdrawn') {
            getMessageApi().error('탈퇴한 회원의 내역은 수정·삭제할 수 없습니다.');
          } else {
            showErrors({ reason: '수정·삭제 사유를 입력하세요.' });
          }
          return;
        }
        closeAfterDone();
        getMessageApi().success('삭제했습니다.');
      },
    });
  };

  // ───────── 보기 모드 안내 ─────────
  let viewNotice: string | null = null;
  if (mode === 'view' && grant) {
    if (grant.USEYN === 'n') viewNotice = '삭제된 내역입니다. 수정하거나 되살릴 수 없습니다.';
    else if (isWithdrawn(grantMember)) viewNotice = '탈퇴한 회원의 내역은 수정·삭제할 수 없습니다.';
  }

  const logColumns: ColumnsType<NwdPointGrantLog> = [
    { title: '일시', key: 'CREATED', width: 128, render: (_v, l) => fmtDateTime(l.CREATED) },
    { title: '관리자', key: 'ADMIN_ID', width: 130, render: (_v, l) => adminLabel(l.ADMIN_ID) },
    {
      title: '구분',
      key: 'ACTION',
      width: 56,
      align: 'center',
      render: (_v, l) => (l.ACTION === 'update' ? '수정' : '삭제'),
    },
    { title: '바뀐 내용', key: 'change', render: (_v, l) => changeText(l) },
    { title: '사유', key: 'REASON', render: (_v, l) => l.REASON },
  ];

  const readOnly = mode === 'view';
  const partnerEditable = mode === 'create' || (mode === 'edit' && isManual);
  const badgeEditable = mode === 'create' || (mode === 'edit' && isManual);
  const memoLabel = mode === 'create' || isManual ? '부여 사유' : '관리자 메모';
  const memoRequired = mode === 'create' || isManual;

  const memberLine = member
    ? (() => {
        const cells = memberCells(member);
        return [cells.name, cells.birthyear, cells.mobile, member.ID].join(' · ');
      })()
    : null;

  const modalTitle =
    mode === 'create'
      ? '포인트 부여'
      : mode === 'edit'
        ? '포인트 부여 내역 수정'
        : '포인트 부여 내역';

  const footer =
    mode === 'create' ? (
      <div className="modal-footer-right">
        <Button onClick={() => void handleRequestClose()}>취소</Button>
        <SaveButton state={saveState} onClick={handleCreateSave} />
      </div>
    ) : mode === 'edit' ? (
      <FormFooter
        left={
          <Button danger onClick={handleDelete}>
            삭제
          </Button>
        }
      >
        <Button onClick={() => void handleRequestClose()}>취소</Button>
        <SaveButton state={saveState} onClick={handleEditSave} />
      </FormFooter>
    ) : (
      <div className="modal-footer-right">
        <Button onClick={() => void handleRequestClose()}>닫기</Button>
      </div>
    );

  return (
    <>
      <Modal
        open={open}
        title={modalTitle}
        onCancel={() => void handleRequestClose()}
        closable={{ 'aria-label': '닫기' }}
        closeIcon={<CloseOutlined aria-label="닫기" />}
        centered
        width={640}
        destroyOnHidden
        keyboard={!memberPickOpen && !partnerPickOpen}
        footer={footer}
      >
        <div className="pg-form">
          {viewNotice && <div className="pg-notice">{viewNotice}</div>}

          {/* ① ID */}
          <RecordIdRow value={grant?.GRANTID ?? null} />

          {/* ② 회원 */}
          <FormRow id="member" label="회원" required={mode === 'create'} error={errors.member}>
            {member ? (
              <div className="pg-member-line">
                <span>{memberLine}</span>
                <span className="pg-hint pg-hint-inline">
                  현재 제주사랑포인트 {fmtPoint(member.JEJULOVEPOINT)}
                </span>
              </div>
            ) : mode === 'create' ? null : (
              <span>-</span>
            )}
            {mode === 'create' && (
              <div className="pg-actions">
                <Button size="small" onClick={() => setMemberPickOpen(true)}>
                  {member ? '변경' : '회원 선택'}
                </Button>
              </div>
            )}
          </FormRow>

          {/* ③ 포인트 종류 */}
          <FormRow id="type" label="포인트 종류" required={mode === 'create'} error={errors.type}>
            {mode === 'create' ? (
              <Radio.Group
                value={pointType}
                onChange={(e) => handleSelectType(e.target.value as PointType)}
                options={typeCodes.map((c) => ({ value: c.CODE, label: c.CODE_NAME }))}
              />
            ) : (
              <span>{typeName(grant?.POINT_TYPE ?? null) || '-'}</span>
            )}
          </FormRow>

          {mode !== 'create' && grant && (
            <>
              {/* ③-1 부여 방식 / 부여일시 / 부여자 */}
              <PlainRow label="부여 방식">
                {[
                  GRANT_METHOD_LABEL[grant.GRANT_METHOD],
                  fmtDateTime(grant.GRANT_AT),
                  grant.GRANTED_BY
                    ? (tables.NWD_ADMIN.find((a) => a.ADMIN_ID === grant.GRANTED_BY)?.ADMIN_NAME ??
                      grant.GRANTED_BY)
                    : '-',
                ].join(' · ')}
              </PlainRow>
              {/* ③-2 출처 */}
              {sourceText() && (
                <PlainRow label="출처">
                  <span className="mono-text">{sourceText()}</span>
                </PlainRow>
              )}
            </>
          )}

          {/* ④ 제휴처 (방문인증) */}
          {activeType === 'VISIT' && (
            <FormRow id="partner" label="제휴처" required={partnerEditable} error={errors.partner}>
              {partner ? (
                <div className="pg-partner-line">
                  <PartnerNameText partner={partner} contentsMap={contentsMap} />
                  <span> · {partner.PARTNERID}</span>
                  <span> · 인증 시 포인트 {fmtPoint(partner.REWARDPOINT)}</span>
                </div>
              ) : (
                <span className="pg-hint pg-hint-inline">{partnerEditable ? '선택된 제휴처가 없습니다.' : '-'}</span>
              )}
              {partnerEditable && (
                <div className="pg-actions">
                  <Button size="small" onClick={() => setPartnerPickOpen(true)}>
                    제휴처 검색
                  </Button>
                </div>
              )}
            </FormRow>
          )}

          {/* ⑤ 배지 (배지획득) */}
          {activeType === 'BADGE' && (
            <FormRow id="badge" label="배지" required={badgeEditable} error={errors.badge}>
              {badgeEditable ? (
                <Select<string>
                  aria-label="배지"
                  showSearch
                  optionFilterProp="label"
                  placeholder="배지를 선택하세요"
                  value={badgeId ?? undefined}
                  options={badgeOptions}
                  onChange={handleSelectBadge}
                  status={errors.badge ? 'error' : undefined}
                  style={{ width: '100%' }}
                />
              ) : (
                <span>{badge ? badge.BADGE_NAME_KR : '-'}</span>
              )}
            </FormRow>
          )}

          {/* ⑥ 포인트 */}
          <FormRow
            id="point"
            label="포인트"
            required={!readOnly}
            error={errors.point}
            hint={mode === 'create' && activeType ? POINT_GUIDE[activeType] : undefined}
          >
            {readOnly ? (
              <span>{grant ? fmtPoint(grant.POINT) : '-'}</span>
            ) : (
              <InputNumber<number>
                aria-label="포인트"
                value={point}
                controls={false}
                changeOnWheel={false}
                step={1}
                suffix="P"
                placeholder={`${POINT_MIN.toLocaleString('ko-KR')}~${POINT_MAX.toLocaleString('ko-KR')}`}
                status={errors.point ? 'error' : undefined}
                onKeyDown={handlePointKeyDown}
                onChange={(v) => {
                  setPoint(v == null ? null : Number(v));
                  clearError('point');
                }}
                style={{ width: 200 }}
              />
            )}
          </FormRow>

          {/* ⑦ 탐나는전 적립 횟수 */}
          {activeType === 'TAMNA' && member && tamnaCount != null && (
            <FormRow id="tamna" label="탐나는전 적립 횟수">
              <span>
                올해 탐나는전 적립 {tamnaCount} / {TAMNA_YEAR_LIMIT}회
              </span>
              {mode === 'create' && (tamnaCount >= TAMNA_YEAR_LIMIT || errors.tamna) && (
                <div className="pg-error" role="alert">
                  올해 탐나는전 적립이 20회라 더 부여할 수 없습니다.
                </div>
              )}
            </FormRow>
          )}

          {/* ⑦-1 가입 서약 포인트(부여 모드, 회원을 고른 뒤) */}
          {mode === 'create' && activeType === 'PLEDGE' && member && (
            <FormRow id="pledge" label="가입 서약 포인트">
              {pledgeExisting ? (
                <div className="pg-error" role="alert">
                  {pledgeDupText(pledgeExisting.GRANTID)}
                </div>
              ) : (
                <span className="pg-hint pg-hint-inline">가입 서약 포인트를 아직 받지 않은 회원입니다.</span>
              )}
            </FormRow>
          )}

          {/* ⑧ 부여 사유 / 관리자 메모 */}
          <FormRow id="memo" label={memoLabel} required={memoRequired && !readOnly} error={errors.memo}>
            {readOnly ? (
              <div className="pg-multiline">{grant?.MEMO ?? '-'}</div>
            ) : (
              <ByteLimitInput
                textarea
                rows={3}
                aria-label={memoLabel}
                value={memo}
                maxBytes={MEMO_MAX_BYTES}
                status={errors.memo ? 'error' : undefined}
                onChange={(v) => {
                  setMemo(v);
                  clearError('memo');
                }}
              />
            )}
          </FormRow>

          {/* ⑨ 수정·삭제 사유 */}
          {mode === 'edit' && (
            <FormRow id="reason" label="수정·삭제 사유" required error={errors.reason}>
              <ByteLimitInput
                textarea
                rows={3}
                aria-label="수정·삭제 사유"
                value={reason}
                maxBytes={REASON_MAX_BYTES}
                status={errors.reason ? 'error' : undefined}
                onChange={(v) => {
                  setReason(v);
                  clearError('reason');
                }}
              />
            </FormRow>
          )}

          {/* ⑩ 변경 이력 */}
          {mode !== 'create' && (
            <div className="pg-log">
              <div className="pg-log-title">변경 이력</div>
              {logsOfGrant.length === 0 ? (
                <div className="pg-log-empty">변경 이력이 없습니다.</div>
              ) : (
                <Table<NwdPointGrantLog>
                  rowKey="LOGID"
                  size="small"
                  bordered
                  pagination={false}
                  columns={logColumns}
                  dataSource={logsOfGrant}
                />
              )}
            </div>
          )}
        </div>
      </Modal>

      <MemberPickModal
        open={memberPickOpen}
        onClose={() => setMemberPickOpen(false)}
        onSelect={handleSelectMember}
      />
      <PartnerSearchModal
        open={partnerPickOpen}
        onClose={() => setPartnerPickOpen(false)}
        onSelect={(list) => {
          if (list[0]) handleSelectPartner(list[0]);
        }}
      />
    </>
  );
}

/**
 * MEM-04-P01 포인트 부여 / 부여 내역 수정 팝업 (기획서 6.21절, mem.html MEM-04-P01, T38)
 * - 부여: 회원·종류·(제휴처|배지)·포인트·사유 → 확인 창 → 원장 1건(방문인증이면 관리자 등록 인증 이력 1건도)
 * - 수정: 수정 권한 + 정상 + 비탈퇴 회원. 포인트·메모(관리자 부여 내역은 제휴처·배지도), 수정·삭제 사유 필수, 변경 이력 표
 * - 보기: 그 밖의 경우(안내 문구 하나)
 * 열릴 때마다 본문을 새로 만들어 입력·모드를 처음 값으로 되돌린다(닫으면 본문을 내린다).
 */
export function PointGrantModal(props: PointGrantModalProps) {
  if (!props.open) return null;
  return <PointGrantBody {...props} />;
}
