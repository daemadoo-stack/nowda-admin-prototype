import { Button, Input, Table, type InputRef } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getMessageApi } from '../../app/unsaved';
import { useDb } from '../../data/db';
import {
  evaluateQrAdd,
  type QrLinkItem,
  type QrLinkStatus,
} from './partnerRepo';

export type QrLinkSectionProps = {
  partnerId: string | null;
  items: readonly QrLinkItem[];
  canEdit: boolean;
  onChange: (nextItems: QrLinkItem[]) => void;
};

const QR_STATUS_LABEL: Record<QrLinkStatus, string> = {
  linked: '연결됨',
  pending_add: '추가 예정',
  pending_new: '추가 예정(신규 TagID)',
  pending_unlink: '해제 예정',
};

const QR_STATUS_CLASS: Record<QrLinkStatus, string> = {
  linked: 'partner-qr-status-linked',
  pending_add: 'partner-qr-status-add',
  pending_new: 'partner-qr-status-add',
  pending_unlink: 'partner-qr-status-unlink',
};

/**
 * PTN-02 ③ 연결된 QR(태그) 영역 (기획서 6.7절, ptn.html PTN-02, D-05·D-14④·Q-PTN-04)
 * - QR 대장(VJ_DGT_RGD_ID_STORE)의 PARTNERID가 기준이며, 실제 반영은 폼 [저장] 시 일괄 처리한다.
 */
export function QrLinkSection({
  partnerId,
  items,
  canEdit,
  onChange,
}: QrLinkSectionProps) {
  const [tagInput, setTagInput] = useState('');
  const [qrError, setQrError] = useState<string | null>(null);
  const inputRef = useRef<InputRef>(null);

  useEffect(() => {
    if (!canEdit && qrError) {
      setQrError(null);
    }
  }, [canEdit, qrError]);

  const handleAdd = () => {
    if (!canEdit) return;
    const evaluation = evaluateQrAdd(
      tagInput,
      items,
      partnerId,
      useDb.getState().tables
    );

    if (evaluation.kind === 'error') {
      setQrError(evaluation.message);
      inputRef.current?.focus();
      return;
    }

    setQrError(null);
    setTagInput('');

    if (evaluation.kind === 'revert') {
      onChange(
        items.map((item) =>
          item.storeCode === evaluation.storeCode
            ? { ...item, status: 'linked' }
            : item
        )
      );
      return;
    }

    if (evaluation.warning) {
      getMessageApi().warning(evaluation.warning);
    }
    onChange([...items, evaluation.item]);
  };

  const handleUnlink = useCallback(
    (record: QrLinkItem) => {
      if (!canEdit) return;
      // '추가 예정' / '추가 예정(신규 TagID)' 행은 표에서 바로 제거 (Q-PTN-04)
      if (record.status === 'pending_add' || record.status === 'pending_new') {
        onChange(items.filter((item) => item.storeCode !== record.storeCode));
        return;
      }
      // '연결됨' 행은 '해제 예정'으로 전환
      onChange(
        items.map((item) =>
          item.storeCode === record.storeCode
            ? { ...item, status: 'pending_unlink' }
            : item
        )
      );
    },
    [canEdit, items, onChange]
  );

  const handleRevert = useCallback(
    (storeCode: string) => {
      if (!canEdit) return;
      onChange(
        items.map((item) =>
          item.storeCode === storeCode ? { ...item, status: 'linked' } : item
        )
      );
    },
    [canEdit, items, onChange]
  );

  const columns: ColumnsType<QrLinkItem> = useMemo(() => {
    const base: ColumnsType<QrLinkItem> = [
      {
        title: 'TagID',
        dataIndex: 'storeCode',
        key: 'storeCode',
        align: 'left',
        render: (val: string, record) => (
          <span
            className={
              record.status === 'pending_unlink'
                ? 'mono-text partner-qr-faint'
                : 'mono-text'
            }
          >
            {val}
          </span>
        ),
      },
      {
        title: '태그 유형',
        dataIndex: 'storeType',
        key: 'storeType',
        width: 110,
        align: 'center',
        render: (val: string | null, record) => (
          <span
            className={
              record.status === 'pending_unlink' ? 'partner-qr-faint' : undefined
            }
          >
            {val || '-'}
          </span>
        ),
      },
      {
        title: '상태',
        dataIndex: 'status',
        key: 'status',
        width: 190,
        align: 'center',
        render: (status: QrLinkStatus) => (
          <span className={QR_STATUS_CLASS[status]}>
            {QR_STATUS_LABEL[status]}
          </span>
        ),
      },
    ];

    if (canEdit) {
      base.push({
        title: '동작',
        key: 'action',
        width: 120,
        align: 'center',
        render: (_val, record) =>
          record.status === 'pending_unlink' ? (
            <Button
              size="small"
              onClick={() => handleRevert(record.storeCode)}
            >
              되돌리기
            </Button>
          ) : (
            <Button size="small" onClick={() => handleUnlink(record)}>
              연결 해제
            </Button>
          ),
      });
    }

    return base;
  }, [canEdit, handleRevert, handleUnlink]);

  return (
    <div className="partner-qr-section">
      {canEdit && (
        <div className="partner-qr-toolbar">
          <div className="sys-form-inline">
            <Input
              ref={inputRef}
              aria-label="TagID"
              placeholder="TagID"
              value={tagInput}
              status={qrError ? 'error' : undefined}
              onChange={(e) => {
                setTagInput(e.target.value);
                if (qrError) setQrError(null);
              }}
              onPressEnter={(e) => {
                e.preventDefault();
                handleAdd();
              }}
              className="partner-qr-input"
            />
            <Button onClick={handleAdd}>QR 연결 추가</Button>
          </div>
          {qrError && (
            <div className="sys-form-error" role="alert">
              {qrError}
            </div>
          )}
        </div>
      )}

      {items.length === 0 ? (
        <div className="partner-qr-empty">연결된 QR이 없습니다.</div>
      ) : (
        <Table<QrLinkItem>
          size="small"
          bordered
          pagination={false}
          rowKey="storeCode"
          columns={columns}
          dataSource={items as QrLinkItem[]}
          rowClassName={(record) =>
            record.status === 'pending_unlink' ? 'partner-qr-row-unlink' : ''
          }
        />
      )}
    </div>
  );
}
