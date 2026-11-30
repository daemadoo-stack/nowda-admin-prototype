import { useState } from 'react';
import { useCrumbSuffix } from '../../../app/tabsStore';
import { RoleForm } from './RoleForm';
import { RoleList } from './RoleList';

type RoleView =
  | { mode: 'list' }
  | { mode: 'create' }
  | { mode: 'edit'; roleId: string };

/**
 * SYS-03·SYS-04 권한 관리 (목록 ↔ 등록·수정 폼 전환)
 */
export function RolePage() {
  const [view, setView] = useState<RoleView>({ mode: 'list' });

  useCrumbSuffix(
    view.mode === 'create' ? '등록' : view.mode === 'edit' ? '수정' : null
  );

  return (
    <>
      <div style={{ display: view.mode === 'list' ? undefined : 'none' }}>
        <RoleList
          onCreate={() => setView({ mode: 'create' })}
          onSelect={(roleId) => setView({ mode: 'edit', roleId })}
        />
      </div>

      {view.mode !== 'list' && (
        <RoleForm
          mode={view.mode}
          roleId={view.mode === 'edit' ? view.roleId : null}
          onBackToList={() => setView({ mode: 'list' })}
          onCreated={(newRoleId) => setView({ mode: 'edit', roleId: newRoleId })}
        />
      )}
    </>
  );
}
