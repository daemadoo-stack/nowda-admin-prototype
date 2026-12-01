import { useEffect, useState } from 'react';
import { usePerm } from '../../app/permission';
import { useCrumbSuffix } from '../../app/tabsStore';
import { useDb } from '../../data/db';
import { PartnerForm } from './PartnerForm';
import { PartnerList } from './PartnerList';

type PartnerView =
  | { mode: 'list' }
  | { mode: 'create' }
  | { mode: 'edit'; partnerId: string };

/**
 * PTN-01·PTN-02 제휴처 정보/혜택 관리 (목록 ↔ 등록·수정 폼 전환)
 */
export function PartnerPage() {
  const perm = usePerm();
  const partners = useDb((s) => s.tables.VJ_DGT_PARTNERS);
  const [view, setView] = useState<PartnerView>({ mode: 'list' });

  useCrumbSuffix(
    view.mode === 'create' ? '등록' : view.mode === 'edit' ? '수정' : null
  );

  // 수정 권한이 사라지면 등록 화면에서 목록으로 복귀
  useEffect(() => {
    if (!perm.update && view.mode === 'create') {
      setView({ mode: 'list' });
    }
  }, [perm.update, view.mode]);

  // 수정 중인 제휴처가 사라지면(초기화 등) 목록으로 복귀
  useEffect(() => {
    if (
      view.mode === 'edit' &&
      !partners.some((p) => p.PARTNERID === view.partnerId)
    ) {
      setView({ mode: 'list' });
    }
  }, [partners, view]);

  return (
    <>
      <div style={{ display: view.mode === 'list' ? undefined : 'none' }}>
        <PartnerList
          onCreate={() => setView({ mode: 'create' })}
          onSelect={(partnerId) => setView({ mode: 'edit', partnerId })}
        />
      </div>

      {view.mode !== 'list' && (
        <PartnerForm
          mode={view.mode}
          partnerId={view.mode === 'edit' ? view.partnerId : null}
          onBackToList={() => setView({ mode: 'list' })}
          onCreated={(newPartnerId) =>
            setView({ mode: 'edit', partnerId: newPartnerId })
          }
        />
      )}
    </>
  );
}
