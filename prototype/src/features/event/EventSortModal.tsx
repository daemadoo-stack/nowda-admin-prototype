import { CloseOutlined } from '@ant-design/icons';
import { Button, Modal } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../../app/authStore';
import { usePerm } from '../../app/permission';
import { getMessageApi } from '../../app/unsaved';
import { SortableList } from '../../components/SortableList';
import { YnTag } from '../../components/YnTag';
import { useDb } from '../../data/db';
import type { VjDgtEvent } from '../../data/types';
import { fmtPeriod, nowStr } from '../../lib/format';

export function compareEventsForDisplay(a: VjDgtEvent, b: VjDgtEvent): number {
  if (a.SORT_ORDER !== b.SORT_ORDER) return a.SORT_ORDER - b.SORT_ORDER;
  const createdDiff = b.CREATED.localeCompare(a.CREATED);
  if (createdDiff !== 0) return createdDiff;
  return a.EVENTID.localeCompare(b.EVENTID);
}

export type EventSortModalProps = {
  open: boolean;
  onClose: () => void;
};

/**
 * EVT-01-P01 이벤트 순서 변경 팝업 (기획서 6.3절, main-evt.html EVT-01-P01, D-18 Q-EVT-02)
 * - 검색 조건과 무관하게 모든 이벤트를 SORT_ORDER 순으로 표시
 * - 행마다 맨 앞에 순서 번호(1부터)를 표시하며, 옮기면 즉시 다시 매김
 */
export function EventSortModal({ open, onClose }: EventSortModalProps) {
  const perm = usePerm();
  const events = useDb((s) => s.tables.VJ_DGT_EVENT);
  const [items, setItems] = useState<VjDgtEvent[]>([]);
  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (open && !prevOpenRef.current) {
      setItems([...events].sort(compareEventsForDisplay));
    }
    prevOpenRef.current = open;
  }, [open, events]);

  const handleApply = () => {
    if (!perm.update) return;
    const orderMap = new Map<string, number>();
    items.forEach((item, idx) => {
      orderMap.set(item.EVENTID, idx + 1);
    });

    const db = useDb.getState();
    const actor = useAuthStore.getState().session?.ADMIN_ID ?? 'admin';
    const now = nowStr();

    const nextRows = db.tables.VJ_DGT_EVENT.map((row) => {
      const nextSort = orderMap.get(row.EVENTID);
      if (nextSort == null) return row;
      return {
        ...row,
        SORT_ORDER: nextSort,
        MODIFIER: actor,
        CHANGED: now,
      };
    });

    db.replaceRows('VJ_DGT_EVENT', nextRows);
    getMessageApi().success('노출 순서를 적용했습니다.');
    onClose();
  };

  return (
    <Modal
      title="이벤트 노출 순서 변경"
      open={open}
      onCancel={onClose}
      closable={{ 'aria-label': '닫기' }}
      closeIcon={<CloseOutlined aria-label="닫기" />}
      width={720}
      centered
      footer={
        <div className="modal-footer-right">
          <Button onClick={onClose}>닫기</Button>
          <Button type="primary" onClick={handleApply}>
            적용
          </Button>
        </div>
      }
    >
      <p className="event-sort-guide">숫자가 낮을수록 앱에서 먼저 보입니다.</p>
      <div className="event-sort-list-scroll">
        <SortableList<VjDgtEvent>
          items={items}
          getId={(item) => item.EVENTID}
          onChange={setItems}
          showOrderNumber
          renderItem={(item) => (
            <div className="event-sort-item">
              <span className="event-sort-title">{item.TITLE_KR}</span>
              <span className="event-sort-period">
                {fmtPeriod(item.STDAY, item.FNSDAY)}
              </span>
              <YnTag value={item.USEYN} />
            </div>
          )}
        />
      </div>
    </Modal>
  );
}
