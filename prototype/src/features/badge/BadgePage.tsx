import { useEffect, useState } from 'react';
import { usePerm } from '../../app/permission';
import { useCrumbSuffix } from '../../app/tabsStore';
import { useDb } from '../../data/db';
import { BadgeForm } from './BadgeForm';
import { BadgeList } from './BadgeList';

type BadgeView =
  | { mode: 'list' }
  | { mode: 'create' }
  | { mode: 'edit'; badgeId: string };

/**
 * BDG-01·BDG-02 배지 정책 관리 (목록 ↔ 등록·수정 폼 전환)
 */
export function BadgePage() {
  const perm = usePerm();
  const policies = useDb((s) => s.tables.VJ_DGT_BADGE_POLICY);
  const [view, setView] = useState<BadgeView>({ mode: 'list' });

  useCrumbSuffix(
    view.mode === 'create' ? '등록' : view.mode === 'edit' ? '수정' : null
  );

  // 수정 권한이 사라지면 등록 화면에서 목록으로 복귀
  useEffect(() => {
    if (!perm.update && view.mode === 'create') {
      setView({ mode: 'list' });
    }
  }, [perm.update, view.mode]);

  // 수정 중인 배지가 사라지면(초기화 등) 목록으로 복귀
  useEffect(() => {
    if (
      view.mode === 'edit' &&
      !policies.some((p) => p.BADGEID === view.badgeId)
    ) {
      setView({ mode: 'list' });
    }
  }, [policies, view]);

  return (
    <>
      <div style={{ display: view.mode === 'list' ? undefined : 'none' }}>
        <BadgeList
          onCreate={() => setView({ mode: 'create' })}
          onSelect={(badgeId) => setView({ mode: 'edit', badgeId })}
        />
      </div>

      {view.mode !== 'list' && (
        <BadgeForm
          mode={view.mode}
          badgeId={view.mode === 'edit' ? view.badgeId : null}
          onBackToList={() => setView({ mode: 'list' })}
          onCreated={(newBadgeId) =>
            setView({ mode: 'edit', badgeId: newBadgeId })
          }
        />
      )}
    </>
  );
}
