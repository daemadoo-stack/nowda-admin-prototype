import { useState } from 'react';
import { useCrumbSuffix } from '../../../app/tabsStore';
import { AdminForm } from './AdminForm';
import { AdminList } from './AdminList';

type AdminView =
  | { mode: 'list' }
  | { mode: 'create' }
  | { mode: 'edit'; adminId: string };

/**
 * SYS-01·SYS-02 관리자 계정 관리 (목록 ↔ 등록·수정 폼 전환)
 */
export function AdminPage() {
  const [view, setView] = useState<AdminView>({ mode: 'list' });

  useCrumbSuffix(
    view.mode === 'create' ? '등록' : view.mode === 'edit' ? '수정' : null
  );

  return (
    <>
      <div style={{ display: view.mode === 'list' ? undefined : 'none' }}>
        <AdminList
          onCreate={() => setView({ mode: 'create' })}
          onSelect={(adminId) => setView({ mode: 'edit', adminId })}
        />
      </div>

      {view.mode !== 'list' && (
        <AdminForm
          mode={view.mode}
          adminId={view.mode === 'edit' ? view.adminId : null}
          onBackToList={() => setView({ mode: 'list' })}
          onCreated={(newAdminId) => setView({ mode: 'edit', adminId: newAdminId })}
        />
      )}
    </>
  );
}
