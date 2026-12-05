import { CloseOutlined } from '@ant-design/icons';
import { Button, Checkbox, Modal } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDb } from '../../data/db';
import {
  buildSpotCategoryModalOptions,
  sortSpotCategoryCodes,
} from './partnerRepo';

export type SpotCategoryModalProps = {
  open: boolean;
  selectedCodes: string[];
  onClose: () => void;
  onConfirm: (codes: string[]) => void;
};

/**
 * PTN-02-P01 태그표(스팟 분류 선택) 팝업 (기획서 6.7절, ptn.html PTN-02-P01, Q-PTN-01)
 * - 사용 중인 스팟 분류(nowdaSpotCategory) 체크 상자 목록
 * - 사용 안 함이 된 분류는 이 제휴처가 이미 고른 경우에만 '(사용 안 함)'과 함께 체크된 채 보이며,
 *   체크를 해제하면 목록에서 사라지고 새로 고를 수 없다.
 * - 다시 열 때마다 현재 폼의 선택 값 기준으로 초기화한다 (Q-CMN-17).
 */
export function SpotCategoryModal({
  open,
  selectedCodes,
  onClose,
  onConfirm,
}: SpotCategoryModalProps) {
  const codeGroups = useDb((s) => s.tables.NWD_CODE_GROUP);
  const codes = useDb((s) => s.tables.NWD_CODE);

  const [draftSelected, setDraftSelected] = useState<string[]>([]);
  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (open && !prevOpenRef.current) {
      const currentTables = useDb.getState().tables;
      setDraftSelected(sortSpotCategoryCodes(currentTables, selectedCodes));
    }
    prevOpenRef.current = open;
  }, [open, selectedCodes]);

  const options = useMemo(
    () =>
      buildSpotCategoryModalOptions(
        { NWD_CODE_GROUP: codeGroups, NWD_CODE: codes },
        draftSelected
      ),
    [codeGroups, codes, draftSelected]
  );

  const selectedSet = useMemo(() => new Set(draftSelected), [draftSelected]);

  const handleToggle = (code: string, checked: boolean) => {
    setDraftSelected((prev) => {
      if (checked) {
        return prev.includes(code) ? prev : [...prev, code];
      }
      return prev.filter((item) => item !== code);
    });
  };

  const handleConfirm = () => {
    const sorted = sortSpotCategoryCodes(
      { NWD_CODE: codes },
      draftSelected
    );
    onConfirm(sorted);
    onClose();
  };

  return (
    <Modal
      open={open}
      title="태그표(스팟 분류)"
      onCancel={onClose}
      closable={{ 'aria-label': '닫기' }}
      closeIcon={<CloseOutlined aria-label="닫기" />}
      centered
      width={400}
      destroyOnHidden
      footer={
        <div className="modal-footer-right">
          <Button onClick={onClose}>닫기</Button>
          <Button type="primary" onClick={handleConfirm}>
            확인
          </Button>
        </div>
      }
    >
      <div className="spot-category-modal-body">
        <p className="spot-category-modal-guide">
          포인트 지급·홍보용 QR은 &apos;기타&apos;를 고르세요. 사용자 목록에
          보이지 않게 하려면 &apos;해당 언어 앱 노출&apos;을 모두 N으로 두세요.
        </p>

        {options.length === 0 ? (
          <div className="data-table-empty">선택할 수 있는 스팟 분류가 없습니다.</div>
        ) : (
          <div className="spot-category-check-list" role="group" aria-label="스팟 분류 목록">
            {options.map((opt) => (
              <Checkbox
                key={opt.code}
                checked={selectedSet.has(opt.code)}
                onChange={(e) => handleToggle(opt.code, e.target.checked)}
                className={opt.inactive ? 'spot-category-check-inactive' : undefined}
              >
                {opt.label}
              </Checkbox>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
