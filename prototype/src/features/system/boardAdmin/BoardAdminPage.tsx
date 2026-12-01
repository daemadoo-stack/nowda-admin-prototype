import { useEffect, useState } from 'react';
import { usePerm } from '../../../app/permission';
import { useCrumbSuffix } from '../../../app/tabsStore';
import { useDb } from '../../../data/db';
import { BoardForm } from './BoardForm';
import { BoardList } from './BoardList';

type BoardAdminView =
  | { mode: 'list' }
  | { mode: 'create' }
  | { mode: 'edit'; boardId: string; justCreated?: boolean };

/**
 * BRD-01·BRD-02 게시판 관리 (목록 ↔ 등록·수정 전환)
 */
export function BoardAdminPage() {
  const perm = usePerm();
  const boards = useDb((s) => s.tables.NWD_BOARD);
  const [view, setView] = useState<BoardAdminView>({ mode: 'list' });

  useCrumbSuffix(
    view.mode === 'create' ? '등록' : view.mode === 'edit' ? '수정' : null
  );

  useEffect(() => {
    if (!perm.update && view.mode === 'create') {
      setView({ mode: 'list' });
    }
  }, [perm.update, view.mode]);

  useEffect(() => {
    if (
      view.mode === 'edit' &&
      !boards.some((b) => b.BOARD_ID === view.boardId)
    ) {
      setView({ mode: 'list' });
    }
  }, [boards, view]);

  return (
    <>
      <div style={{ display: view.mode === 'list' ? undefined : 'none' }}>
        <BoardList
          onCreate={() => setView({ mode: 'create' })}
          onSelect={(boardId) => setView({ mode: 'edit', boardId })}
        />
      </div>

      {view.mode !== 'list' && (
        <BoardForm
          mode={view.mode}
          boardId={view.mode === 'edit' ? view.boardId : null}
          showCreatedNotice={view.mode === 'edit' && Boolean(view.justCreated)}
          onBackToList={() => setView({ mode: 'list' })}
          onCreated={(newBoardId) =>
            setView({ mode: 'edit', boardId: newBoardId, justCreated: true })
          }
        />
      )}
    </>
  );
}
