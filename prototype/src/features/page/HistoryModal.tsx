import { Button, Modal, Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getMessageApi, getModalApi } from '../../app/unsaved';
import { useDb } from '../../data/db';
import { adminName, pageLangsDisplay } from '../../data/selectors';
import type { NwdPageRevision } from '../../data/types';
import { fmtDateTime } from '../../lib/format';
import { PreviewModal } from './PreviewModal';
import {
  nextPageRevNo,
  restorePageRevision,
  revParticle,
} from './publish';

export type HistoryModalProps = {
  open: boolean;
  pageId: string | null;
  publishedRev: number | null;
  /** 수정 권한 && 삭제되지 않은 페이지일 때만 [되돌리기] 표시 */
  canRestore: boolean;
  onClose: () => void;
  onRestored: (restoredFromRev: number, newRevNo: number) => void;
};

/**
 * PGE-02-P03 게시 이력 팝업 (기획서 6.19절, pge.html PGE-02-P03, T20 §4)
 * - 게시 이력 행은 고치거나 지우지 않는다.
 * - 되돌리기는 새 게시본으로 즉시 게시(Q-PGE-02 확정).
 */
export function HistoryModal({
  open,
  pageId,
  publishedRev,
  canRestore,
  onClose,
  onRestored,
}: HistoryModalProps) {
  const tables = useDb((s) => s.tables);
  const [previewRev, setPreviewRev] = useState<NwdPageRevision | null>(null);

  useEffect(() => {
    if (!open) {
      setPreviewRev(null);
    }
  }, [open]);

  const revisions = useMemo(() => {
    if (!pageId) return [];
    return tables.NWD_PAGE_REVISION.filter((r) => r.PAGEID === pageId).sort(
      (a, b) => b.REV_NO - a.REV_NO
    );
  }, [tables.NWD_PAGE_REVISION, pageId]);

  const handleRestoreClick = useCallback(
    (rev: NwdPageRevision) => {
      if (!pageId || !canRestore) return;
      const nextRev = nextPageRevNo(tables.NWD_PAGE_REVISION, pageId);
      const particle = revParticle(nextRev);
      getModalApi().confirm({
        title: null,
        icon: null,
        content: `게시본 #${rev.REV_NO} 내용으로 되돌릴까요? 새 게시본 #${nextRev}${particle} 바로 게시되고, 작성 중 내용도 이 게시본 내용으로 바뀝니다. 저장하지 않았거나 게시하지 않은 변경은 사라집니다.`,
        cancelText: '취소',
        okText: '확인',
        centered: true,
        onOk: () => {
          const { revision } = restorePageRevision(pageId, rev);
          onRestored(rev.REV_NO, revision.REV_NO);
          onClose();
          getMessageApi().success(
            `게시본 #${rev.REV_NO} 내용으로 되돌려 #${revision.REV_NO}${revParticle(revision.REV_NO)} 게시했습니다.`
          );
        },
      });
    },
    [pageId, canRestore, tables.NWD_PAGE_REVISION, onRestored, onClose]
  );

  const columns: ColumnsType<NwdPageRevision> = useMemo(
    () => [
      {
        title: '게시본',
        dataIndex: 'REV_NO',
        key: 'REV_NO',
        width: 108,
        align: 'center',
        render: (revNo: number) => (
          <span className="pge-hist-rev-cell">
            <span className="mono">#{revNo}</span>
            {revNo === publishedRev && (
              <Tag color="blue" className="pge-status-tag pge-status-published">
                현재
              </Tag>
            )}
          </span>
        ),
      },
      {
        title: '게시 일시',
        dataIndex: 'PUBLISHED_AT',
        key: 'PUBLISHED_AT',
        width: 148,
        align: 'center',
        render: (dt: string) => fmtDateTime(dt),
      },
      {
        title: '게시자',
        dataIndex: 'PUBLISHED_BY',
        key: 'PUBLISHED_BY',
        width: 112,
        align: 'center',
        render: (id: string) => adminName(tables, id),
      },
      {
        title: '게시 언어',
        key: 'langs',
        width: 140,
        align: 'center',
        render: (_val, rev) => pageLangsDisplay(rev.DATA.langs),
      },
      {
        title: '섹션',
        key: 'sections',
        width: 126,
        align: 'center',
        render: (_val, rev) => {
          const total = rev.DATA.sections.length;
          const visible = rev.DATA.sections.filter((s) => !s.hidden).length;
          return `보이는 ${visible} / 전체 ${total}`;
        },
      },
      {
        title: '메모',
        dataIndex: 'MEMO',
        key: 'MEMO',
        minWidth: 180,
        render: (_val, rev) => {
          const restoredFrom = rev.RESTORED_FROM_REV;
          const memoText = rev.MEMO?.trim() || '';
          if (restoredFrom != null) {
            const defaultLabel = `#${restoredFrom}에서 되돌림`;
            const extraMemo =
              memoText && memoText !== defaultLabel ? memoText : null;
            return (
              <span className="pge-hist-memo-cell">
                <Tag className="pge-hist-restore-tag">{defaultLabel}</Tag>
                {extraMemo && <span>{extraMemo}</span>}
              </span>
            );
          }
          return memoText || '-';
        },
      },
      {
        title: '동작',
        key: 'actions',
        width: 162,
        align: 'center',
        render: (_val, rev) => (
          <div className="pge-hist-actions">
            <Button size="small" onClick={() => setPreviewRev(rev)}>
              미리보기
            </Button>
            {canRestore && rev.REV_NO !== publishedRev && (
              <Button size="small" onClick={() => handleRestoreClick(rev)}>
                되돌리기
              </Button>
            )}
          </div>
        ),
      },
    ],
    [tables, publishedRev, canRestore, handleRestoreClick]
  );

  return (
    <>
      <Modal
        open={open}
        title="게시 이력"
        width={1000}
        style={{ maxWidth: 'calc(100vw - 32px)' }}
        centered
        destroyOnHidden
        onCancel={onClose}
        footer={
          <div className="pge-modal-footer">
            <Button onClick={onClose}>닫기</Button>
          </div>
        }
      >
        <Table<NwdPageRevision>
          rowKey="REVID"
          size="small"
          bordered
          columns={columns}
          dataSource={revisions}
          scroll={{ x: 'max-content' }}
          locale={{
            emptyText: (
              <div className="data-table-empty">게시한 적이 없습니다.</div>
            ),
          }}
          pagination={{
            pageSize: 10,
            showSizeChanger: false,
            hideOnSinglePage: revisions.length <= 10,
          }}
        />
      </Modal>

      <PreviewModal
        open={previewRev !== null}
        data={previewRev?.DATA ?? null}
        targetLabel={previewRev ? `게시본 #${previewRev.REV_NO}` : ''}
        onClose={() => setPreviewRev(null)}
      />
    </>
  );
}
