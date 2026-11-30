import { Button, Input, Modal, Select } from 'antd';
import { useEffect, useId, useState } from 'react';
import type { PrivacyReason } from '../data/types';

export type PrivacyReasonModalProps = {
  open: boolean;
  onCancel: () => void;
  onConfirm: (reason: PrivacyReason, detail: string) => void;
  loading?: boolean;
};

const PRIVACY_REASON_OPTIONS: Array<{ value: PrivacyReason; label: PrivacyReason }> = [
  { value: '상품 발송', label: '상품 발송' },
  { value: '민원 처리', label: '민원 처리' },
  { value: '운영 통계 작성', label: '운영 통계 작성' },
  { value: '기타', label: '기타' },
];

const MAX_DETAIL_LEN = 200;

/**
 * CMN-P04 개인정보 엑셀 다운로드 사유 입력 팝업 (기획서 4.7절, cmn.html CMN-P04)
 * - 사유 필수(상품 발송 / 민원 처리 / 운영 통계 작성 / 기타)
 * - 상세 사유: '기타'면 필수, 200자 제한(maxLength=200), 아래 '0/200' 글자 수 표시
 * - 버튼 오른쪽 정렬: [취소] [다운로드]
 */
export function PrivacyReasonModal({
  open,
  onCancel,
  onConfirm,
  loading = false,
}: PrivacyReasonModalProps) {
  const reasonId = useId();
  const detailId = useId();

  const [reason, setReason] = useState<PrivacyReason | undefined>(undefined);
  const [detail, setDetail] = useState<string>('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason(undefined);
      setDetail('');
      setReasonError(null);
      setDetailError(null);
    }
  }, [open]);

  const isDetailRequired = reason === '기타';

  const handleReasonChange = (val: PrivacyReason) => {
    setReason(val);
    setReasonError(null);
    if (val !== '기타') {
      setDetailError(null);
    }
  };

  const handleDetailChange = (val: string) => {
    const capped = val.slice(0, MAX_DETAIL_LEN);
    setDetail(capped);
    if (detailError) {
      setDetailError(null);
    }
  };

  const handleConfirm = () => {
    let valid = true;
    if (!reason) {
      setReasonError('사유를 선택하세요.');
      valid = false;
    }
    if (reason === '기타' && !detail.trim()) {
      setDetailError('상세 사유를 입력하세요.');
      valid = false;
    }
    if (!valid || !reason) {
      return;
    }
    onConfirm(reason, detail.trim());
  };

  return (
    <Modal
      open={open}
      title="개인정보 다운로드 사유"
      onCancel={onCancel}
      centered
      width={460}
      destroyOnHidden
      footer={[
        <Button key="cancel" onClick={onCancel} disabled={loading}>
          취소
        </Button>,
        <Button key="confirm" type="primary" loading={loading} onClick={handleConfirm}>
          다운로드
        </Button>,
      ]}
    >
      <p className="privacy-reason-guide">
        개인정보가 포함된 파일입니다. 다운로드 사유를 입력하면 이력이 남습니다.
      </p>

      <div className="privacy-reason-field">
        <label htmlFor={reasonId} className="privacy-reason-label is-required">
          사유
        </label>
        <Select<PrivacyReason>
          id={reasonId}
          placeholder="선택"
          value={reason}
          options={PRIVACY_REASON_OPTIONS}
          onChange={handleReasonChange}
          status={reasonError ? 'error' : undefined}
          style={{ width: '100%' }}
        />
        {reasonError && (
          <div className="field-error-text" role="alert">
            {reasonError}
          </div>
        )}
      </div>

      <div className="privacy-reason-field">
        <label
          htmlFor={detailId}
          className={
            isDetailRequired
              ? 'privacy-reason-label is-required'
              : 'privacy-reason-label'
          }
        >
          상세 사유
        </label>
        <Input.TextArea
          id={detailId}
          rows={4}
          maxLength={MAX_DETAIL_LEN}
          showCount={{
            formatter: ({ count, maxLength }) =>
              `${count}/${maxLength ?? MAX_DETAIL_LEN}`,
          }}
          value={detail}
          onChange={(e) => handleDetailChange(e.target.value)}
          status={detailError ? 'error' : undefined}
          placeholder="상세 사유 입력 (200자 이내)"
        />
        {detailError && (
          <div className="field-error-text" role="alert">
            {detailError}
          </div>
        )}
      </div>
    </Modal>
  );
}
