import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePerm } from '../../app/permission';
import { useCrumbSuffix } from '../../app/tabsStore';
import { PagePanel } from '../../components/PagePanel';
import { useDb } from '../../data/db';
import { termsStatus, termsTypeRows, todayYmd } from '../../data/selectors';
import { TermsTypeTable } from './TermsTypeTable';
import { TermsVersionForm } from './TermsVersionForm';
import { TermsVersionList, type TermsStatusFilter } from './TermsVersionList';

type TermsView =
  | { mode: 'list' }
  | { mode: 'create'; termsType: string }
  | { mode: 'detail'; tmvid: string };

/**
 * TRM-01·TRM-02 나우다 약관 관리 (목록 ↔ 버전 등록·수정·보기 전환)
 */
export function TermsPage() {
  const perm = usePerm();
  const tables = useDb((s) => s.tables);
  const termsVersions = tables.NWD_TERMS_VERSION;

  const [todayTick, setTodayTick] = useState(0);
  const today = useMemo(() => {
    void todayTick;
    return todayYmd();
  }, [todayTick]);

  const typeRows = useMemo(
    () => termsTypeRows(tables, today),
    [tables, today]
  );

  const [selectedType, setSelectedType] = useState<string | null>(
    () => typeRows[0]?.code ?? null
  );
  const [statusFilter, setStatusFilter] = useState<TermsStatusFilter>('all');
  const [view, setView] = useState<TermsView>({ mode: 'list' });

  const selectedRow = useMemo(() => {
    if (selectedType) {
      const found = typeRows.find((r) => r.code === selectedType);
      if (found) return found;
    }
    return typeRows[0] ?? null;
  }, [typeRows, selectedType]);

  // 현재 선택한 종류가 사라졌거나 초기 null 상태에서 코드가 추가된 경우 동기화
  useEffect(() => {
    const nextCode = selectedRow?.code ?? null;
    if (nextCode !== selectedType) {
      setSelectedType(nextCode);
    }
  }, [selectedRow, selectedType]);

  // 브레드크럼 끝 글자: 등록 / 수정 / 보기 / null (4.6절 useCrumbSuffix)
  const crumbSuffix = useMemo<'등록' | '수정' | '보기' | null>(() => {
    if (view.mode === 'list') return null;
    if (view.mode === 'create') return '등록';
    const target = termsVersions.find((v) => v.TMVID === view.tmvid);
    if (!target) return null;
    const sameType = termsVersions.filter((v) => v.TERMS_TYPE === target.TERMS_TYPE);
    const st = termsStatus(target, sameType, today);
    const editable = perm.update && (st === 'draft' || st === 'scheduled');
    return editable ? '수정' : '보기';
  }, [view, termsVersions, today, perm.update]);

  useCrumbSuffix(crumbSuffix);

  // 수정 권한이 사라지면 등록 화면에서 목록으로 복귀
  useEffect(() => {
    if (!perm.update && view.mode === 'create') {
      setView({ mode: 'list' });
    }
  }, [perm.update, view.mode]);

  // 조회 중인 버전이 사라지면(초기화 등) 목록으로 복귀
  useEffect(() => {
    if (
      view.mode === 'detail' &&
      !termsVersions.some((v) => v.TMVID === view.tmvid)
    ) {
      setView({ mode: 'list' });
    }
  }, [termsVersions, view]);

  const handleBackToList = useCallback(() => {
    setView({ mode: 'list' });
    setTodayTick((t) => t + 1);
  }, []);

  const handleCreated = useCallback((newTmvid: string) => {
    setView({ mode: 'detail', tmvid: newTmvid });
    setTodayTick((t) => t + 1);
  }, []);

  const handleSwitchToCreate = useCallback((termsType: string) => {
    setSelectedType(termsType);
    setView({ mode: 'create', termsType });
    setTodayTick((t) => t + 1);
  }, []);

  const handleStatusRefresh = useCallback(() => {
    setTodayTick((t) => t + 1);
  }, []);

  const detailVersion = useMemo(() => {
    if (view.mode !== 'detail') return null;
    return termsVersions.find((v) => v.TMVID === view.tmvid) ?? null;
  }, [view, termsVersions]);

  const formTermsType =
    view.mode === 'create'
      ? view.termsType
      : detailVersion?.TERMS_TYPE ?? selectedRow?.code ?? '';

  return (
    <>
      <div style={{ display: view.mode === 'list' ? undefined : 'none' }}>
        <PagePanel title="나우다 약관 관리">
          <div className="terms-page-split">
            <TermsTypeTable
              rows={typeRows}
              selectedType={selectedRow?.code ?? null}
              onSelect={(code) => setSelectedType(code)}
            />
            <TermsVersionList
              selectedRow={selectedRow}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              onSelectVersion={(tmvid) => setView({ mode: 'detail', tmvid })}
              onCreateVersion={(termsType) =>
                setView({ mode: 'create', termsType })
              }
            />
          </div>
        </PagePanel>
      </div>

      {view.mode !== 'list' && (
        <TermsVersionForm
          mode={view.mode}
          termsType={formTermsType}
          tmvid={view.mode === 'detail' ? view.tmvid : null}
          onBackToList={handleBackToList}
          onCreated={handleCreated}
          onSwitchToCreate={handleSwitchToCreate}
          onStatusRefresh={handleStatusRefresh}
        />
      )}
    </>
  );
}
