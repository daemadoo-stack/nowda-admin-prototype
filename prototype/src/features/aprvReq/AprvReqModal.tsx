import { Button, Descriptions, Input, Modal, type DescriptionsProps } from 'antd';
import type { TextAreaRef } from 'antd/es/input/TextArea';
import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../../app/authStore';
import { getPerm, usePerm } from '../../app/permission';
import {
  confirmUnsaved,
  getMessageApi,
  getModalApi,
  useUnsavedGuard,
} from '../../app/unsaved';
import { MaskedName } from '../../components/MaskedName';
import { StoredImage } from '../../components/StoredImage';
import { useDb } from '../../data/db';
import { addApprovalGrant } from '../../data/pointLedger';
import { codeName, memberById } from '../../data/selectors';
import { extractUploadFileId } from '../../lib/fileStore';
import { fmtDateTime, fmtNumber, nowStr } from '../../lib/format';
import { displayMemberName, isWithdrawn } from '../../lib/memberDisplay';

export type AprvReqModalProps = {
  reqId: string | null;
  open: boolean;
  onClose: () => void;
};

const MAX_REJECT_REASON_LEN = 1000;
const DESTROYED_FILE_TEXT = '서류 파기됨(승인·거절 처리 후 자동 삭제)';
const WITHDRAWN_APPROVE_NOTICE = '탈퇴한 회원의 신청은 승인할 수 없습니다.';

/**
 * MEM-03-P01 승인/거절 처리 팝업 (기획서 6.6절, mem.html MEM-03-P01, T09)
 * - 제목 '승인/거절 처리', 2열 Descriptions 배치
 * - 대기(PEND): 첨부 이미지(StoredImage 너비 240, 누르면 antd Image 미리보기), 거절 사유(1,000자 제한, 0/1000)
 * - 승인·거절: 첨부 파기 문구, 처리일시 표시, 버튼 [닫기]만
 * - 취소(CNCL): 첨부 '-', 처리일시 표시, 버튼 [닫기]만
 * - 탈퇴 회원의 대기 건: 신청자 '탈퇴회원'(링크 없음), [승인] 비활성 + 회색 안내, [거절]은 허용
 */
export function AprvReqModal({ reqId, open, onClose }: AprvReqModalProps) {
  const { update: canUpdate } = usePerm();
  const aprvReqs = useDb((s) => s.tables.VJ_DGT_RGD_ID_APRV_REQ);
  const members = useDb((s) => s.tables.VJ_DGT_RGD_ID);
  const codes = useDb((s) => s.tables.NWD_CODE);

  const [rejectReason, setRejectReason] = useState<string>('');
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState<boolean>(false);

  const rejectTextareaRef = useRef<TextAreaRef>(null);
  const closeConfirmingRef = useRef<boolean>(false);

  const req =
    open && reqId ? aprvReqs.find((r) => r.APRV_REQ_ID === reqId) : undefined;
  const member = req
    ? memberById({ VJ_DGT_RGD_ID: members }, req.VJ_DGT_RGD_ID)
    : undefined;
  const withdrawn = isWithdrawn(member);
  const isPending = req?.APRV_STS === 'PEND';

  const isDirty =
    open && Boolean(req) && isPending && canUpdate && rejectReason.length > 0;

  useUnsavedGuard(isDirty);

  useEffect(() => {
    if (open) {
      setRejectReason('');
      setRejectError(null);
      setPreviewOpen(false);
    }
  }, [open, reqId]);

  const handleRequestClose = async () => {
    if (previewOpen || closeConfirmingRef.current) {
      return;
    }
    if (isDirty) {
      closeConfirmingRef.current = true;
      try {
        const ok = await confirmUnsaved('close');
        if (!ok) return;
      } finally {
        closeConfirmingRef.current = false;
      }
    }
    onClose();
  };

  const handleApproveClick = () => {
    if (!req || req.APRV_STS !== 'PEND' || !canUpdate || !member || withdrawn) {
      return;
    }

    const applicantDisplay = displayMemberName(member);
    const pointFormatted = fmtNumber(req.APRV_REQ_PNT);

    getModalApi().confirm({
      title: null,
      icon: null,
      content: `${applicantDisplay} 님에게 제주사랑포인트 ${pointFormatted}P를 적립합니다. 승인할까요?`,
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: () => {
        const db = useDb.getState();
        const actorId = useAuthStore.getState().session?.ADMIN_ID ?? 'admin';
        if (!getPerm(actorId, 'aprvReq').update) return;

        const latestReq = db.tables.VJ_DGT_RGD_ID_APRV_REQ.find(
          (r) => r.APRV_REQ_ID === req.APRV_REQ_ID
        );
        if (!latestReq || latestReq.APRV_STS !== 'PEND') return;

        const latestMember = db.tables.VJ_DGT_RGD_ID.find(
          (m) => m.ID === latestReq.VJ_DGT_RGD_ID
        );
        if (!latestMember || isWithdrawn(latestMember)) return;

        const uploadedFileId = extractUploadFileId(latestReq.FILEPATH);
        if (uploadedFileId) {
          db.update('NWD_FILE', uploadedFileId, { USEYN: 'n' });
        }

        const actDtm = nowStr();
        // Q-MEM-07: 거절 사유를 입력한 채 [승인]해도 사유는 저장하지 않는다.
        // A-08: VERIFICATE_ID는 건드리지 않는다.
        db.update('VJ_DGT_RGD_ID_APRV_REQ', latestReq.APRV_REQ_ID, {
          APRV_STS: 'APRV',
          APRV_ACTOR_ID: actorId,
          APRV_ACT_DTM: actDtm,
          APRV_RJCT_RSN: null,
          FILEPATH: null,
        });
        // [D-42] 회원 포인트를 더하지 않는다: 원장에 '신청 승인' 1건을 남기고 정상 내역 합으로 다시 계산한다.
        addApprovalGrant(latestReq, actorId, actDtm);

        setRejectReason('');
        setRejectError(null);
        setPreviewOpen(false);
        getMessageApi().success(
          `승인했습니다. 제주사랑포인트 ${fmtNumber(latestReq.APRV_REQ_PNT)}P가 적립되었습니다.`
        );
      },
    });
  };

  const handleRejectClick = () => {
    if (!req || req.APRV_STS !== 'PEND' || !canUpdate) {
      return;
    }

    const trimmedReason = rejectReason.trim();
    if (!trimmedReason) {
      setRejectError('거절 사유를 입력하세요.');
      rejectTextareaRef.current?.focus();
      return;
    }

    getModalApi().confirm({
      title: null,
      icon: null,
      content: '거절할까요? 첨부 서류는 자동 삭제됩니다.',
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: () => {
        const db = useDb.getState();
        const actorId = useAuthStore.getState().session?.ADMIN_ID ?? 'admin';
        if (!getPerm(actorId, 'aprvReq').update) return;

        const latestReq = db.tables.VJ_DGT_RGD_ID_APRV_REQ.find(
          (r) => r.APRV_REQ_ID === req.APRV_REQ_ID
        );
        if (!latestReq || latestReq.APRV_STS !== 'PEND') return;

        const uploadedFileId = extractUploadFileId(latestReq.FILEPATH);
        if (uploadedFileId) {
          db.update('NWD_FILE', uploadedFileId, { USEYN: 'n' });
        }

        const actDtm = nowStr();
        db.update('VJ_DGT_RGD_ID_APRV_REQ', latestReq.APRV_REQ_ID, {
          APRV_STS: 'RJCT',
          APRV_RJCT_RSN: trimmedReason,
          APRV_ACTOR_ID: actorId,
          APRV_ACT_DTM: actDtm,
          FILEPATH: null,
        });

        setRejectReason('');
        setRejectError(null);
        setPreviewOpen(false);
        getMessageApi().success('거절했습니다.');
      },
    });
  };

  const renderAttachment = () => {
    if (!req) return '-';
    if (req.APRV_STS === 'PEND') {
      return (
        <StoredImage
          src={req.FILEPATH}
          alt="첨부 이미지"
          width={240}
          preview={{
            visible: previewOpen,
            onVisibleChange: setPreviewOpen,
            mask: '크게 보기',
          }}
        />
      );
    }
    if (req.APRV_STS === 'APRV' || req.APRV_STS === 'RJCT') {
      return DESTROYED_FILE_TEXT;
    }
    return '-';
  };

  const renderRejectReason = () => {
    if (!req) return '-';
    if (req.APRV_STS === 'PEND') {
      return (
        <div
          className={`aprv-reject-field${rejectError ? ' has-error' : ''}`}
        >
          <Input.TextArea
            ref={rejectTextareaRef}
            aria-label="거절 사유"
            rows={4}
            maxLength={MAX_REJECT_REASON_LEN}
            showCount={{
              formatter: ({ count, maxLength }) =>
                `${count}/${maxLength ?? MAX_REJECT_REASON_LEN}`,
            }}
            value={rejectReason}
            disabled={!canUpdate}
            status={rejectError ? 'error' : undefined}
            placeholder={
              canUpdate ? '거절 시 사유를 입력하세요. (최대 1,000자)' : undefined
            }
            onChange={(e) => {
              const capped = e.target.value.slice(0, MAX_REJECT_REASON_LEN);
              setRejectReason(capped);
              if (rejectError) {
                setRejectError(null);
              }
            }}
          />
          {rejectError && (
            <div className="field-error-text" role="alert">
              {rejectError}
            </div>
          )}
        </div>
      );
    }
    if (req.APRV_STS === 'RJCT' && req.APRV_RJCT_RSN) {
      return <div className="aprv-multiline-text">{req.APRV_RJCT_RSN}</div>;
    }
    return '-';
  };

  const items: DescriptionsProps['items'] = req
    ? [
        {
          key: 'applicant',
          label: '디지털 관광증 신청자',
          children: (
            <MaskedName
              name={member?.NAME ?? null}
              memberId={member ? req.VJ_DGT_RGD_ID : null}
              withdrawn={withdrawn}
            />
          ),
        },
        {
          key: 'reqType',
          label: '승인적립요청타입',
          children:
            codeName({ NWD_CODE: codes }, 'aprvReqType', req.APRV_REQ_TYPE) ||
            '-',
        },
        {
          key: 'reqFromType',
          label: '승인적립요청 신청구분',
          children: req.APRV_REQ_FROM_TYPE
            ? codeName(
                { NWD_CODE: codes },
                'aprvReqFromType',
                req.APRV_REQ_FROM_TYPE
              )
            : '-',
        },
        {
          key: 'reqPoint',
          label: '신청 포인트',
          children: `${fmtNumber(req.APRV_REQ_PNT)}P`,
        },
        {
          key: 'memo',
          label: '비고(사용자입력)',
          span: 2,
          children: req.APRV_REQ_MEMO ? (
            <div className="aprv-multiline-text">{req.APRV_REQ_MEMO}</div>
          ) : (
            '-'
          ),
        },
        {
          key: 'attachment',
          label: '첨부파일',
          span: 2,
          children: renderAttachment(),
        },
        {
          key: 'rejectReason',
          label: '거절 사유',
          span: 2,
          children: renderRejectReason(),
        },
        {
          key: 'status',
          label: '처리 상태',
          children:
            codeName({ NWD_CODE: codes }, 'aprvSts', req.APRV_STS) ||
            req.APRV_STS,
        },
        {
          key: 'actDtm',
          label: '처리일시',
          children: fmtDateTime(req.APRV_ACT_DTM),
        },
      ]
    : [];

  const showWithdrawnNotice = isPending && canUpdate && withdrawn;

  const approveButton = (
    <Button
      type="primary"
      disabled={withdrawn || !member}
      aria-describedby={showWithdrawnNotice ? 'aprv-withdrawn-note' : undefined}
      onClick={handleApproveClick}
    >
      승인
    </Button>
  );

  const footer = (
    <div className="aprv-modal-footer">
      <div className="aprv-modal-footer-btns">
        <Button onClick={() => void handleRequestClose()}>닫기</Button>
        {isPending && canUpdate && (
          <>
            <Button onClick={handleRejectClick}>거절</Button>
            {showWithdrawnNotice ? (
              <span className="aprv-approve-group">
                <span id="aprv-withdrawn-note" className="aprv-withdrawn-note">
                  {WITHDRAWN_APPROVE_NOTICE}
                </span>
                {approveButton}
              </span>
            ) : (
              approveButton
            )}
          </>
        )}
      </div>
    </div>
  );

  return (
    <Modal
      open={open}
      title="승인/거절 처리"
      onCancel={() => void handleRequestClose()}
      keyboard={!previewOpen}
      centered
      width={760}
      destroyOnHidden
      footer={footer}
    >
      {!req ? (
        <p className="aprv-not-found">신청 정보를 찾을 수 없습니다.</p>
      ) : (
        <Descriptions
          bordered
          size="small"
          column={2}
          items={items}
          styles={{
            label: { width: 156, fontWeight: 600, backgroundColor: '#f8fafc' },
          }}
        />
      )}
    </Modal>
  );
}
