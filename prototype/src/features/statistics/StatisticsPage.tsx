import dayjs from 'dayjs';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTabsStore } from '../../app/tabsStore';
import { PagePanel } from '../../components/PagePanel';
import { useDb } from '../../data/db';
import {
  applyStatFilter,
  buildActivePrograms,
} from '../../data/queries/statistics/filter';
import {
  amountMetrics,
  userMetrics,
} from '../../data/queries/statistics/metrics';
import { prepareStatBase } from '../../data/queries/statistics/prepare';
import {
  DEFAULT_STAT_FILTER,
  type StatFilter,
} from '../../data/queries/statistics/types';
import { FilterBar } from './FilterBar';
import { KpiBar } from './KpiBar';
import { CoverageSection } from './sections/CoverageSection';
import { ForeignSection } from './sections/ForeignSection';
import { JoinSection } from './sections/JoinSection';
import { PartnerSection } from './sections/PartnerSection';
import { PivotSection } from './sections/PivotSection';
import { ProgramSection } from './sections/ProgramSection';
import { UseSection } from './sections/UseSection';
import { StatNotes } from './StatNotes';
import './print.css';

type ShortcutItem = {
  id: string;
  label: string;
};

const PRINT_PAGE_STYLE = '@media print { @page { size: A4 landscape; margin: 10mm; } }';

/**
 * STA-01 나우다 통계 (기획서 6.22절, sta.html STA-01, T43 뼈대)
 * - 위에서 아래로: ① 필터 막대 → ② 지표 줄 → ③ 바로가기 줄 → ④ 섹션 ①~⑦ → ⑤ 집계 기준 안내
 * - 필터는 탭 안 React 상태로만 유지(저장 안 함, 미저장 경고 대상 아님)
 * - 저장소 테이블 변경 시 useMemo로 즉시 재계산(STA-02 수정·MEM-04 등록 등 반영, 필터 유지)
 */
export function StatisticsPage() {
  const isActiveTab = useTabsStore((s) => s.activeTab === 'statistics');

  const members = useDb((s) => s.tables.VJ_DGT_RGD_ID);
  const verifications = useDb((s) => s.tables.VJ_DGT_RGD_ID_VERIFICATE);
  const partners = useDb((s) => s.tables.VJ_DGT_PARTNERS);
  const stores = useDb((s) => s.tables.VJ_DGT_RGD_ID_STORE);
  const contents = useDb((s) => s.tables.MOCK_VJ_CONTENTS);
  const codeGroups = useDb((s) => s.tables.NWD_CODE_GROUP);
  const codes = useDb((s) => s.tables.NWD_CODE);
  const statPartners = useDb((s) => s.tables.NWD_STAT_PARTNER);
  const statPrograms = useDb((s) => s.tables.NWD_STAT_PROGRAM);
  const statProgramPartners = useDb((s) => s.tables.NWD_STAT_PROGRAM_PARTNER);
  const statSettings = useDb((s) => s.tables.NWD_STAT_SETTING);

  const [filter, setFilter] = useState<StatFilter>(DEFAULT_STAT_FILTER);
  const [localProgramId, setLocalProgramId] = useState<string | null>(null);
  const prevTitleRef = useRef<string | null>(null);

  // 1) 원천 테이블이 바뀔 때만 prepareStatBase 실행
  const base = useMemo(
    () =>
      prepareStatBase({
        VJ_DGT_RGD_ID: members,
        VJ_DGT_RGD_ID_VERIFICATE: verifications,
        VJ_DGT_PARTNERS: partners,
        VJ_DGT_RGD_ID_STORE: stores,
        MOCK_VJ_CONTENTS: contents,
        NWD_CODE_GROUP: codeGroups,
        NWD_CODE: codes,
        NWD_STAT_PARTNER: statPartners,
      }),
    [
      members,
      verifications,
      partners,
      stores,
      contents,
      codeGroups,
      codes,
      statPartners,
    ]
  );

  const step2Setting = useMemo(
    () => statSettings.find((s) => s.SETTING_ID === 'STEP2') ?? null,
    [statSettings]
  );

  const activePrograms = useMemo(
    () => buildActivePrograms(statPrograms, statProgramPartners),
    [statPrograms, statProgramPartners]
  );

  // 다른 탭(STA-02)에서 프로그램이 삭제되거나 2단계 설정이 사라졌을 때 선택값 정리
  useEffect(() => {
    setFilter((prev) => {
      let next = prev;
      if (
        prev.program &&
        !activePrograms.some((p) => p.programId === prev.program!.programId)
      ) {
        next = { ...next, program: null };
      }
      if (prev.step2 && !step2Setting) {
        next = { ...next, step2: false };
      }
      return next;
    });
    setLocalProgramId((prev) =>
      prev && activePrograms.some((p) => p.programId === prev) ? prev : null
    );
  }, [activePrograms, step2Setting]);

  // 2) 필터·설정 변경 시 applyStatFilter부터 재계산
  const filtered = useMemo(
    () => applyStatFilter(base, filter, step2Setting, activePrograms),
    [base, filter, step2Setting, activePrograms]
  );

  const metrics = useMemo(
    () => userMetrics(filtered.useRows, filtered.lookbackRows),
    [filtered.useRows, filtered.lookbackRows]
  );

  const amounts = useMemo(
    () => amountMetrics(filtered.useRows),
    [filtered.useRows]
  );

  // 현재 섹션 ⑥에서 볼 특화프로그램:
  // 섹션 제목 옆 선택 상자(localProgramId) > ①-8에서 고른 프로그램 > 첫 프로그램(PROGRAM_ID 순)
  const viewedProgram = useMemo(() => {
    if (activePrograms.length === 0) return null;
    if (localProgramId) {
      const local = activePrograms.find((p) => p.programId === localProgramId);
      if (local) return local;
    }
    if (filter.program) {
      const selected = activePrograms.find(
        (p) => p.programId === filter.program!.programId
      );
      if (selected) return selected;
    }
    return activePrograms[0];
  }, [activePrograms, localProgramId, filter.program]);

  // ③ 바로가기 줄 항목
  const shortcuts = useMemo<ShortcutItem[]>(() => {
    const items: ShortcutItem[] = [
      { id: 'sta-sec-use', label: '나우다 사용(인증)' },
      { id: 'sta-sec-foreign', label: '내/외국인 비율' },
      { id: 'sta-sec-partner', label: '제휴처별' },
      { id: 'sta-sec-coverage', label: '제휴처 인증 현황' },
      { id: 'sta-sec-pivot', label: '월별·일자별 표' },
    ];
    if (viewedProgram) {
      items.push({ id: 'sta-sec-program', label: viewedProgram.programName });
    }
    items.push({ id: 'sta-sec-join', label: '나우다 가입' });
    return items;
  }, [viewedProgram]);

  const handleShortcutClick = useCallback((sectionId: string) => {
    const el = document.getElementById(sectionId);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleFilterChange = useCallback(
    (next: StatFilter) => {
      const programChanged =
        filter.program?.programId !== next.program?.programId ||
        filter.program?.mode !== next.program?.mode;
      if (programChanged) {
        setLocalProgramId(null);
      }
      setFilter(next);
    },
    [filter.program]
  );

  const handleReset = useCallback(() => {
    setFilter(DEFAULT_STAT_FILTER);
    setLocalProgramId(null);
  }, []);

  const handleToggleProgramFilter = useCallback(
    (programId: string, onlyThisProgram: boolean) => {
      if (onlyThisProgram) {
        setLocalProgramId(null);
        setFilter((prev) => ({
          ...prev,
          program: { programId, mode: 'in' },
        }));
      } else {
        setLocalProgramId(
          activePrograms[0]?.programId === programId ? null : programId
        );
        setFilter((prev) => ({ ...prev, program: null }));
      }
    },
    [activePrograms]
  );

  const handleSelectPartner = useCallback((partnerName: string) => {
    setFilter((prev) => ({ ...prev, q: partnerName }));
  }, []);

  const handleExcludePartner = useCallback((partnerId: string) => {
    setFilter((prev) =>
      prev.excludes.includes(partnerId)
        ? prev
        : { ...prev, excludes: [...prev.excludes, partnerId] }
    );
  }, []);

  // 인쇄(PDF 저장) 범위 제어: STA-01 탭이 활성일 때만 body 클래스·beforeprint/afterprint 적용
  useEffect(() => {
    if (!isActiveTab) return;
    document.body.classList.add('sta-print-active');

    const onBeforePrint = () => {
      if (prevTitleRef.current === null) {
        prevTitleRef.current = document.title;
      }
      document.title = `나우다_통계_${dayjs().format('YYYY-MM-DD')}`;
      window.dispatchEvent(new Event('resize'));
    };

    const onAfterPrint = () => {
      if (prevTitleRef.current !== null) {
        document.title = prevTitleRef.current;
        prevTitleRef.current = null;
      }
      window.dispatchEvent(new Event('resize'));
    };

    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);

    return () => {
      document.body.classList.remove('sta-print-active');
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
      if (prevTitleRef.current !== null) {
        document.title = prevTitleRef.current;
        prevTitleRef.current = null;
      }
    };
  }, [isActiveTab]);

  const handlePrint = useCallback(() => {
    if (prevTitleRef.current === null) {
      prevTitleRef.current = document.title;
    }
    document.title = `나우다_통계_${dayjs().format('YYYY-MM-DD')}`;
    window.dispatchEvent(new Event('resize'));
    window.print();
    if (prevTitleRef.current !== null) {
      document.title = prevTitleRef.current;
      prevTitleRef.current = null;
    }
  }, []);

  return (
    <PagePanel title="나우다 통계">
      {isActiveTab && <style>{PRINT_PAGE_STYLE}</style>}
      <div className="sta-page">
        <FilterBar
          base={base}
          filter={filter}
          setting={step2Setting}
          activePrograms={activePrograms}
          matchedPartnerCount={filtered.matchedPartnerCount}
          onChange={handleFilterChange}
          onReset={handleReset}
          onPrint={handlePrint}
        />

        <KpiBar
          joinCount={filtered.joinRows.length}
          metrics={metrics}
          amounts={amounts}
          step2Active={Boolean(filter.step2 && step2Setting)}
          step2ExcludedCount={filtered.step2ExcludedCount}
        />

        <nav className="sta-shortcut-bar sta-no-print" aria-label="통계 섹션 바로가기">
          {shortcuts.map((item, idx) => (
            <span key={item.id} className="sta-shortcut-entry">
              {idx > 0 && <span className="sta-shortcut-sep" aria-hidden="true">·</span>}
              <button
                type="button"
                className="sta-shortcut-btn"
                onClick={() => handleShortcutClick(item.id)}
              >
                {item.label}
              </button>
            </span>
          ))}
        </nav>

        <section id="sta-sec-use" className="sta-section">
          <h3 className="sta-section-title">① 나우다 사용(인증)</h3>
          <UseSection
            base={base}
            filter={filter}
            filtered={filtered}
            metrics={metrics}
            amounts={amounts}
            onChangeFilter={setFilter}
          />
        </section>

        <section id="sta-sec-foreign" className="sta-section">
          <h3 className="sta-section-title">② 내/외국인 비율</h3>
          <ForeignSection
            filtered={filtered}
            onSelectPartner={handleSelectPartner}
          />
        </section>

        <section id="sta-sec-partner" className="sta-section">
          <h3 className="sta-section-title">③ 제휴처별 사용수</h3>
          <PartnerSection
            filtered={filtered}
            metrics={metrics}
            amounts={amounts}
            onSelectPartner={handleSelectPartner}
            onExcludePartner={handleExcludePartner}
          />
        </section>

        <section id="sta-sec-coverage" className="sta-section">
          <h3 className="sta-section-title">④ 제휴처 인증 현황</h3>
          <CoverageSection
            base={base}
            filter={filter}
            filtered={filtered}
            activePrograms={activePrograms}
            onSelectPartner={handleSelectPartner}
          />
        </section>

        <section id="sta-sec-pivot" className="sta-section">
          <h3 className="sta-section-title">⑤ 월별·일자별 표</h3>
          <PivotSection
            base={base}
            filter={filter}
            filtered={filtered}
            onSelectPartner={handleSelectPartner}
          />
        </section>

        {viewedProgram && (
          <section id="sta-sec-program" className="sta-section">
            <ProgramSection
              base={base}
              filter={filter}
              setting={step2Setting}
              activePrograms={activePrograms}
              program={viewedProgram}
              onChangeSectionProgram={setLocalProgramId}
              onToggleProgramFilter={handleToggleProgramFilter}
              onSelectPartner={handleSelectPartner}
            />
          </section>
        )}

        <section id="sta-sec-join" className="sta-section">
          <h3 className="sta-section-title">⑦ 나우다 가입</h3>
          <JoinSection base={base} filter={filter} filtered={filtered} />
        </section>

        <StatNotes
          setting={step2Setting}
          exclusions={base.exclusions}
          categoryNameMap={base.categoryNameMap}
          categoryOptions={base.categoryOptions}
        />
      </div>
    </PagePanel>
  );
}
