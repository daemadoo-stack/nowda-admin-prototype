import { useEffect, useState } from 'react';
import { usePerm } from '../../app/permission';
import { useCrumbSuffix } from '../../app/tabsStore';
import { useDb } from '../../data/db';
import { PageEditor } from './PageEditor';
import { PageList } from './PageList';

type PageView =
  | { mode: 'list' }
  | { mode: 'create' }
  | { mode: 'edit'; pageId: string };

/**
 * PGE-01 · PGE-02 페이지 관리 (목록 ↔ 등록·편집 전환)
 */
export function PagePage() {
  const perm = usePerm();
  const pages = useDb((s) => s.tables.NWD_PAGE);

  const [view, setView] = useState<PageView>({ mode: 'list' });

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
      !pages.some((p) => p.PAGEID === view.pageId)
    ) {
      setView({ mode: 'list' });
    }
  }, [pages, view]);

  return (
    <>
      <div style={{ display: view.mode === 'list' ? undefined : 'none' }}>
        <PageList
          onCreate={() => setView({ mode: 'create' })}
          onSelect={(pageId) => setView({ mode: 'edit', pageId })}
        />
      </div>

      {view.mode !== 'list' && (
        <PageEditor
          mode={view.mode}
          pageId={view.mode === 'edit' ? view.pageId : null}
          onBackToList={() => setView({ mode: 'list' })}
          onCreated={(newPageId) => setView({ mode: 'edit', pageId: newPageId })}
        />
      )}
    </>
  );
}
