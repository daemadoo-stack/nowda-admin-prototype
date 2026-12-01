import { Button, Input, Modal } from 'antd';
import { useEffect, useId, useMemo, useState } from 'react';
import type { PageData } from '../../data/pageSchema';
import { pageLangsDisplay } from '../../data/selectors';
import { computePageDiff, formatPageDiff, revParticle } from './publish';

export type PublishModalProps = {
  open: boolean;
  nextRevNo: number;
  draftData: PageData;
  currentRevisionData: PageData | null;
  onCancel: () => void;
  onConfirm: (memo: string) => void;
};

/**
 * PGE-02-P04 게시 확인 팝업 (기획서 6.19절, pge.html PGE-02-P04, T20 §3)
 */
export function PublishModal({
  open,
  nextRevNo,
  draftData,
  currentRevisionData,
  onCancel,
  onConfirm,
}: PublishModalProps) {
  const memoId = useId();
  const [memo, setMemo] = useState('');

  useEffect(() => {
    if (open) {
      setMemo('');
    }
  }, [open]);

  const diffText = useMemo(
    () => formatPageDiff(computePageDiff(currentRevisionData, draftData)),
    [currentRevisionData, draftData]
  );

  const langsText = useMemo(
    () => pageLangsDisplay(draftData.langs),
    [draftData.langs]
  );

  return (
    <Modal
      open={open}
      title="페이지 게시"
      width={540}
      centered
      destroyOnHidden
      onCancel={onCancel}
      footer={
        <div className="pge-modal-footer">
          <Button onClick={onCancel}>취소</Button>
          <Button type="primary" onClick={() => onConfirm(memo)}>
            게시
          </Button>
        </div>
      }
    >
      <div className="pge-publish-modal-body">
        <p className="pge-publish-lead">
          게시본 #{nextRevNo}
          {revParticle(nextRevNo)} 게시합니다. 게시하면 사용자 페이지에 바로
          반영됩니다.
        </p>

        <div className="pge-publish-summary">
          <div className="pge-publish-summary-row">
            <span className="pge-publish-summary-label">게시 언어:</span>{' '}
            <span>{langsText}</span>
          </div>
          <div className="pge-publish-summary-row">
            <span className="pge-publish-summary-label">바뀐 점:</span>{' '}
            <span>{diffText}</span>
          </div>
        </div>

        <div className="pge-publish-memo-field">
          <label htmlFor={memoId} className="pge-publish-memo-label">
            게시 메모
          </label>
          <Input.TextArea
            id={memoId}
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            maxLength={200}
            showCount
            rows={3}
            placeholder="변경 내용을 간단히 입력하세요. (선택)"
          />
        </div>
      </div>
    </Modal>
  );
}
