import { useEffect, useState } from 'react';
import { usePerm } from '../../app/permission';
import { useCrumbSuffix } from '../../app/tabsStore';
import { useDb } from '../../data/db';
import { PostForm } from './PostForm';
import { PostList } from './PostList';

type BoardPostView =
  | { mode: 'list' }
  | { mode: 'create' }
  | { mode: 'edit'; postId: string };

export type BoardPostPageProps = {
  boardId: string;
};

/**
 * BRD-03·BRD-04 게시판 게시글 화면 (목록 ↔ 등록·수정 전환)
 * - 게시판 설정(4가지)과 게시판명을 NWD_BOARD에서 실시간으로 읽어 반영한다.
 */
export function BoardPostPage({ boardId }: BoardPostPageProps) {
  const perm = usePerm();
  const board = useDb(
    (s) => s.tables.NWD_BOARD.find((b) => b.BOARD_ID === boardId) ?? null
  );
  const posts = useDb((s) => s.tables.NWD_BOARD_POST);

  const [view, setView] = useState<BoardPostView>({ mode: 'list' });
  const [refreshTick, setRefreshTick] = useState(0);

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
      !posts.some((p) => p.POSTID === view.postId && p.BOARD_ID === boardId)
    ) {
      setView({ mode: 'list' });
    }
  }, [posts, view, boardId]);

  if (!board || board.USEYN !== 'y') {
    return null;
  }

  const handleBackToList = () => {
    setView({ mode: 'list' });
    setRefreshTick((t) => t + 1);
  };

  return (
    <>
      <div style={{ display: view.mode === 'list' ? undefined : 'none' }}>
        <PostList
          board={board}
          refreshTick={refreshTick}
          onCreate={() => setView({ mode: 'create' })}
          onSelect={(postId) => setView({ mode: 'edit', postId })}
        />
      </div>

      {view.mode !== 'list' && (
        <PostForm
          board={board}
          mode={view.mode}
          postId={view.mode === 'edit' ? view.postId : null}
          onBackToList={handleBackToList}
          onCreated={(newPostId) => setView({ mode: 'edit', postId: newPostId })}
        />
      )}
    </>
  );
}
