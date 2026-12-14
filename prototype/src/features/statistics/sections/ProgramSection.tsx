import { Button, Col, Row, Select, Table, type TableColumnsType } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { applyStatFilter } from '../../../data/queries/statistics/filter';
import {
  amountMetrics,
  countBy,
  monthList,
  userMetrics,
} from '../../../data/queries/statistics/metrics';
import { normalizePartnerQuery } from '../../../data/queries/statistics/prepare';
import type {
  ActiveStatProgram,
  StatBase,
  StatFilter,
  UseRow,
} from '../../../data/queries/statistics/types';
import type { NwdStatSetting } from '../../../data/types';
import { ColumnChart, type ColumnChartItem } from '../charts/ColumnChart';
import { DonutChart, type DonutChartItem } from '../charts/DonutChart';
import {
  HeatTable,
  type HeatColumn,
  type HeatFixedColumn,
  type HeatTableRowBase,
} from '../charts/HeatTable';
import {
  STAT_DOMESTIC_COLOR,
  STAT_FOREIGN_COLOR,
  STAT_PRIMARY,
} from '../charts/palette';
import { PartnerLink } from '../PartnerLink';
import { StatCard } from '../StatCard';
import {
  fmtRate,
  fmtShortMoney,
  fmtStatNumber,
  fmtWon,
  rateNumber,
  type StatCardExcel,
} from '../statFormat';

export type ProgramSectionProps = {
  base: StatBase;
  filter: StatFilter;
  setting: NwdStatSetting | null;
  activePrograms: readonly ActiveStatProgram[];
  program: ActiveStatProgram;
  onChangeSectionProgram: (programId: string) => void;
  onToggleProgramFilter: (programId: string, onlyThisProgram: boolean) => void;
  onSelectPartner: (partnerName: string) => void;
};

type C23Row = {
  partnerId: string;
  partnerName: string;
  startDate: string | null;
  startDateDisplay: string;
  categoryText: string;
  ownerLabel: string;
  uses: number;
  share: number;
  uniqueUsers: number;
  repeatUsers: number;
  reusers: number;
  domesticUses: number;
  foreignUses: number;
  foreignRate: number;
  expected: number;
};

type C24Row = HeatTableRowBase & {
  partnerId: string;
  partnerName: string;
  total: number;
};

const PROGRAM_PAGE_SIZE = 20;

/**
 * STA-01 섹션 ⑥ 특화프로그램 참여업체 — 섹션 머리 및 카드 C20~C24 (기획서 6.22.2절 섹션 ⑥, T47)
 * - 이 섹션은 ①-8(특화프로그램)을 뺀 나머지 필터를 모두 따르고, S-17 '참여업체 실적' 인증만 센다.
 * - 배치: C20 한 줄 / C21·C22 2열 / C23 한 줄 / C24 한 줄.
 */
export function ProgramSection({
  base,
  filter,
  setting,
  activePrograms,
  program,
  onChangeSectionProgram,
  onToggleProgramFilter,
  onSelectPartner,
}: ProgramSectionProps) {
  const [c23Page, setC23Page] = useState(1);

  // ①-8을 뺀 필터 (C20 '전체 사용의 x%' 분모용)
  const filterWithoutProgram = useMemo<StatFilter>(
    () => (filter.program === null ? filter : { ...filter, program: null }),
    [filter]
  );

  // ①-8 대신 이 섹션의 프로그램 참여업체 실적(S-17)으로 고정한 필터
  const filterForProgram = useMemo<StatFilter>(
    () => ({
      ...filter,
      program: { programId: program.programId, mode: 'in' },
    }),
    [filter, program.programId]
  );

  const baseFiltered = useMemo(
    () => applyStatFilter(base, filterWithoutProgram, setting, activePrograms),
    [base, filterWithoutProgram, setting, activePrograms]
  );

  const programFiltered = useMemo(
    () => applyStatFilter(base, filterForProgram, setting, activePrograms),
    [base, filterForProgram, setting, activePrograms]
  );

  const baseTotalUses = baseFiltered.useRows.length;
  const hasProgramUses = programFiltered.useRows.length > 0;

  const progMetrics = useMemo(
    () => userMetrics(programFiltered.useRows, programFiltered.lookbackRows),
    [programFiltered.useRows, programFiltered.lookbackRows]
  );

  const progAmounts = useMemo(
    () => amountMetrics(programFiltered.useRows),
    [programFiltered.useRows]
  );

  const { progDomesticUses, progForeignUses } = useMemo(() => {
    let domestic = 0;
    let foreign = 0;
    for (const row of programFiltered.useRows) {
      if (row.frgnYn === 'Y') foreign += 1;
      else domestic += 1;
    }
    return { progDomesticUses: domestic, progForeignUses: foreign };
  }, [programFiltered.useRows]);

  // 프로그램의 전체 참여업체 수 (유효한 일반 제휴처 기준)
  const totalProgramPartners = useMemo(() => {
    let count = 0;
    for (const partnerId of program.partnerStartMap.keys()) {
      const info = base.partnerMap.get(partnerId);
      if (info && info.categories.length > 0) count += 1;
    }
    return count;
  }, [program.partnerStartMap, base.partnerMap]);

  const isFilterProgramOnly =
    filter.program?.programId === program.programId &&
    filter.program?.mode === 'in';

  // 기간 안 월 목록 (과거 → 최근 / 최근 → 과거)
  const monthsAsc = useMemo(
    () => monthList(filter, base.useRange, base.today),
    [filter, base.useRange, base.today]
  );

  const monthsDesc = useMemo(() => [...monthsAsc].reverse(), [monthsAsc]);

  // ── C20 참여업체 실적 ─────────────────────────────────────────────
  const c20Title = `${program.programName} 참여업체 실적`;
  const c20Sub = `참여업체 ${fmtStatNumber(totalProgramPartners)}곳 · 시작일이 있는 업체는 그날부터의 인증만 셈 · 위 필터(기간·내외국인·2단계 기준 등) 적용`;

  const c20Excel = useMemo<StatCardExcel>(() => {
    const header = ['구분', '값'];
    if (!hasProgramUses) {
      return { sheet: c20Title, header, rows: [] };
    }
    return {
      sheet: c20Title,
      header,
      rows: [
        ['사용수', progMetrics.uses],
        ['전체 사용수 대비(%)', rateNumber(progMetrics.uses, baseTotalUses)],
        ['순사용자', progMetrics.uniqueUsers],
        ['2회 이상 사용자', progMetrics.repeatUsers],
        ['재사용자(30일 이상)', progMetrics.reusers],
        ['내국인 사용수', progDomesticUses],
        ['외국인 사용수', progForeignUses],
        ['고객혜택금액(추정)', progAmounts.benefit],
        ['제휴처 소비금액(추정)', progAmounts.spend],
        ['예상추정소비금액', progAmounts.expected],
      ],
    };
  }, [
    c20Title,
    hasProgramUses,
    progMetrics,
    baseTotalUses,
    progDomesticUses,
    progForeignUses,
    progAmounts,
  ]);

  // ── C21 월별 사용수 ───────────────────────────────────────────────
  const c21Data = useMemo<ColumnChartItem[]>(() => {
    if (!hasProgramUses) return [];
    const byMonth = countBy(programFiltered.useRows, (r) => r.month);
    return monthsAsc.map((m) => ({
      key: m.ym,
      label: m.ym,
      tooltipLabel: m.label,
      value: byMonth.get(m.ym) ?? 0,
    }));
  }, [hasProgramUses, programFiltered.useRows, monthsAsc]);

  const c21Excel = useMemo<StatCardExcel>(
    () => ({
      sheet: '월별 사용수',
      header: ['연월', '사용수'],
      rows: hasProgramUses ? c21Data.map((d) => [d.key, d.value]) : [],
    }),
    [hasProgramUses, c21Data]
  );

  // ── C22 내/외국인 사용수 ──────────────────────────────────────────
  const c22Data = useMemo<DonutChartItem[]>(() => {
    if (!hasProgramUses) return [];
    return [
      {
        key: 'N',
        label: '내국인',
        value: progDomesticUses,
        color: STAT_DOMESTIC_COLOR,
      },
      {
        key: 'Y',
        label: '외국인',
        value: progForeignUses,
        color: STAT_FOREIGN_COLOR,
      },
    ];
  }, [hasProgramUses, progDomesticUses, progForeignUses]);

  const c22Excel = useMemo<StatCardExcel>(
    () => ({
      sheet: '내/외국인 사용수',
      header: ['구분', '사용수'],
      rows: hasProgramUses ? c22Data.map((d) => [d.label, d.value]) : [],
    }),
    [hasProgramUses, c22Data]
  );

  // ── C23 업체별 실적 ───────────────────────────────────────────────
  const c23Rows = useMemo<C23Row[]>(() => {
    const ownerSet = new Set(filter.ownerTypes);
    const categorySet = new Set(filter.categories);
    const excludeSet = new Set(filter.excludes);
    const trimmedQ = filter.q.trim();
    const normQ = trimmedQ ? normalizePartnerQuery(trimmedQ) : '';

    const useByPartner = new Map<string, UseRow[]>();
    for (const row of programFiltered.useRows) {
      const list = useByPartner.get(row.partnerId);
      if (list) list.push(row);
      else useByPartner.set(row.partnerId, [row]);
    }

    const lookbackByPartner = new Map<string, UseRow[]>();
    for (const row of programFiltered.lookbackRows) {
      const list = lookbackByPartner.get(row.partnerId);
      if (list) list.push(row);
      else lookbackByPartner.set(row.partnerId, [row]);
    }

    const totalUses = progMetrics.uses;
    const list: C23Row[] = [];

    for (const [partnerId, startDate] of program.partnerStartMap) {
      const info = base.partnerMap.get(partnerId);
      if (!info || info.categories.length === 0) continue;

      // ①-4·①-5·①-9·①-10으로 빠진 업체는 숨김
      if (ownerSet.size > 0 && !ownerSet.has(info.ownerType)) continue;
      if (
        categorySet.size > 0 &&
        !info.categories.some((c) => categorySet.has(c))
      ) {
        continue;
      }
      if (normQ && !info.normalizedName.includes(normQ)) continue;
      if (excludeSet.size > 0 && excludeSet.has(info.partnerId)) continue;

      const pRows = useByPartner.get(partnerId) ?? [];
      const pLookback = lookbackByPartner.get(partnerId) ?? pRows;
      const pm = userMetrics(pRows, pLookback);
      const pa = amountMetrics(pRows);

      let domesticUses = 0;
      let foreignUses = 0;
      for (const r of pRows) {
        if (r.frgnYn === 'Y') foreignUses += 1;
        else domesticUses += 1;
      }

      list.push({
        partnerId,
        partnerName: info.name,
        startDate,
        startDateDisplay: startDate ?? '전체 기간',
        categoryText: info.categoryNames.join(', '),
        ownerLabel: info.ownerLabel,
        uses: pm.uses,
        share: totalUses > 0 ? pm.uses / totalUses : 0,
        uniqueUsers: pm.uniqueUsers,
        repeatUsers: pm.repeatUsers,
        reusers: pm.reusers,
        domesticUses,
        foreignUses,
        foreignRate: pm.uses > 0 ? foreignUses / pm.uses : -1,
        expected: pa.expected,
      });
    }

    list.sort((a, b) => {
      if (b.uses !== a.uses) return b.uses - a.uses;
      return a.partnerName.localeCompare(b.partnerName, 'ko');
    });

    return list;
  }, [
    program.partnerStartMap,
    base.partnerMap,
    filter.ownerTypes,
    filter.categories,
    filter.q,
    filter.excludes,
    programFiltered.useRows,
    programFiltered.lookbackRows,
    progMetrics.uses,
  ]);

  useEffect(() => {
    setC23Page(1);
  }, [program.programId, c23Rows]);

  const c23Columns = useMemo<TableColumnsType<C23Row>>(
    () => [
      {
        title: '업체명',
        dataIndex: 'partnerName',
        key: 'partnerName',
        sorter: (a, b) => a.partnerName.localeCompare(b.partnerName, 'ko'),
        render: (_: unknown, r: C23Row) =>
          r.uses > 0 ? (
            <PartnerLink name={r.partnerName} onSelect={onSelectPartner} />
          ) : (
            <span className="sta-partner-no-use">
              <span>{r.partnerName}</span>
              <span className="sta-muted-note">(인증 없음)</span>
            </span>
          ),
      },
      {
        title: '참여 시작일',
        dataIndex: 'startDateDisplay',
        key: 'startDate',
        sorter: (a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? ''),
      },
      {
        title: '카테고리',
        dataIndex: 'categoryText',
        key: 'categoryText',
        sorter: (a, b) => a.categoryText.localeCompare(b.categoryText, 'ko'),
      },
      {
        title: '공영/민영',
        dataIndex: 'ownerLabel',
        key: 'ownerLabel',
        sorter: (a, b) => a.ownerLabel.localeCompare(b.ownerLabel, 'ko'),
      },
      {
        title: '사용수',
        dataIndex: 'uses',
        key: 'uses',
        align: 'right',
        sorter: (a, b) => a.uses - b.uses,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '비중',
        key: 'share',
        align: 'right',
        sorter: (a, b) => a.share - b.share,
        render: (_: unknown, r: C23Row) => fmtRate(r.uses, progMetrics.uses),
      },
      {
        title: '이용자수(1인)',
        dataIndex: 'uniqueUsers',
        key: 'uniqueUsers',
        align: 'right',
        sorter: (a, b) => a.uniqueUsers - b.uniqueUsers,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '2회 이상',
        dataIndex: 'repeatUsers',
        key: 'repeatUsers',
        align: 'right',
        sorter: (a, b) => a.repeatUsers - b.repeatUsers,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '재사용자(30일+)',
        dataIndex: 'reusers',
        key: 'reusers',
        align: 'right',
        sorter: (a, b) => a.reusers - b.reusers,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '내국인',
        dataIndex: 'domesticUses',
        key: 'domesticUses',
        align: 'right',
        sorter: (a, b) => a.domesticUses - b.domesticUses,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '외국인',
        dataIndex: 'foreignUses',
        key: 'foreignUses',
        align: 'right',
        sorter: (a, b) => a.foreignUses - b.foreignUses,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '외국인 비중',
        key: 'foreignRate',
        align: 'right',
        sorter: (a, b) => a.foreignRate - b.foreignRate,
        render: (_: unknown, r: C23Row) =>
          fmtRate(r.foreignUses, r.domesticUses + r.foreignUses),
      },
      {
        title: '예상추정소비금액',
        dataIndex: 'expected',
        key: 'expected',
        align: 'right',
        sorter: (a, b) => a.expected - b.expected,
        render: (v: number) => fmtStatNumber(v),
      },
    ],
    [progMetrics.uses, onSelectPartner]
  );

  const c23Excel = useMemo<StatCardExcel>(() => {
    const header = [
      '업체명',
      '참여 시작일',
      '카테고리',
      '공영/민영',
      '사용수',
      '비중(%)',
      '이용자수',
      '2회 이상',
      '재사용자(30일 이상)',
      '내국인 사용수',
      '외국인 사용수',
      '외국인 비중(%)',
      '예상추정소비금액',
    ];
    if (c23Rows.length === 0) {
      return { sheet: '업체별 실적', header, rows: [] };
    }
    return {
      sheet: '업체별 실적',
      header,
      rows: [
        ...c23Rows.map((r) => [
          r.partnerName,
          r.startDateDisplay,
          r.categoryText,
          r.ownerLabel,
          r.uses,
          rateNumber(r.uses, progMetrics.uses),
          r.uniqueUsers,
          r.repeatUsers,
          r.reusers,
          r.domesticUses,
          r.foreignUses,
          rateNumber(r.foreignUses, r.domesticUses + r.foreignUses),
          r.expected,
        ]),
        [
          `합계 (${fmtStatNumber(c23Rows.length)}곳)`,
          '',
          '',
          '',
          progMetrics.uses,
          rateNumber(progMetrics.uses, progMetrics.uses),
          progMetrics.uniqueUsers,
          progMetrics.repeatUsers,
          progMetrics.reusers,
          progDomesticUses,
          progForeignUses,
          rateNumber(progForeignUses, progDomesticUses + progForeignUses),
          progAmounts.expected,
        ],
      ],
    };
  }, [
    c23Rows,
    progMetrics,
    progDomesticUses,
    progForeignUses,
    progAmounts.expected,
  ]);

  // ── C24 업체 - 월별 사용수 ────────────────────────────────────────
  const monthColumns = useMemo<HeatColumn[]>(
    () =>
      monthsDesc.map((m) => ({
        key: m.ym,
        label: m.label,
        tooltip: m.partial
          ? `${m.label} (${m.start} ~ ${m.end}, 일부)`
          : m.label,
        width: 108,
      })),
    [monthsDesc]
  );

  const c24Rows = useMemo<C24Row[]>(() => {
    if (!hasProgramUses || monthsDesc.length === 0) return [];
    const map = new Map<string, C24Row>();

    for (const row of programFiltered.useRows) {
      let entry = map.get(row.partnerId);
      if (!entry) {
        entry = {
          key: row.partnerId,
          partnerId: row.partnerId,
          partnerName: row.partnerName,
          values: {},
          total: 0,
        };
        map.set(row.partnerId, entry);
      }
      entry.values[row.month] = (entry.values[row.month] ?? 0) + 1;
      entry.total += 1;
    }

    return Array.from(map.values()).sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      return a.partnerName.localeCompare(b.partnerName, 'ko');
    });
  }, [hasProgramUses, monthsDesc.length, programFiltered.useRows]);

  const c24FixedColumns = useMemo<HeatFixedColumn<C24Row>[]>(
    () => [
      {
        key: 'partnerName',
        title: '업체명',
        width: 180,
        fixed: true,
        sorter: (a, b) => a.partnerName.localeCompare(b.partnerName, 'ko'),
        render: (r) => (
          <PartnerLink name={r.partnerName} onSelect={onSelectPartner} />
        ),
      },
    ],
    [onSelectPartner]
  );

  const c24Excel = useMemo<StatCardExcel>(() => {
    const header = ['업체명', ...monthsDesc.map((m) => m.ym)];
    if (!hasProgramUses || c24Rows.length === 0 || monthsDesc.length === 0) {
      return { sheet: '업체 - 월별 사용수', header, rows: [] };
    }
    return {
      sheet: '업체 - 월별 사용수',
      header,
      rows: c24Rows.map((r) => [
        r.partnerName,
        ...monthsDesc.map((m) => r.values[m.ym] ?? 0),
      ]),
    };
  }, [hasProgramUses, c24Rows, monthsDesc]);

  const c23MaxPage = Math.max(1, Math.ceil(c23Rows.length / PROGRAM_PAGE_SIZE));
  const safeC23Page = Math.min(c23Page, c23MaxPage);

  return (
    <>
      <div className="sta-section-head">
        <h3 className="sta-section-title">
          ⑥ {program.programName} 참여업체
        </h3>
        {activePrograms.length >= 2 && (
          <Select<string>
            size="small"
            className="sta-section-program-select sta-no-print"
            aria-label="특화프로그램 선택"
            value={program.programId}
            onChange={onChangeSectionProgram}
            popupMatchSelectWidth={false}
            options={activePrograms.map((p) => ({
              value: p.programId,
              label: p.programName,
            }))}
          />
        )}
      </div>

      <div className="sta-section-body">
        {/* C20 한 줄 */}
        <Row gutter={[12, 12]}>
          <Col span={24}>
            <StatCard
              title={c20Title}
              sub={c20Sub}
              extra={
                <Button
                  size="small"
                  type={isFilterProgramOnly ? 'default' : 'primary'}
                  ghost={!isFilterProgramOnly}
                  onClick={() =>
                    onToggleProgramFilter(
                      program.programId,
                      !isFilterProgramOnly
                    )
                  }
                >
                  {isFilterProgramOnly
                    ? '전체 업체로 돌아가기'
                    : '통계 전체를 참여업체로 보기'}
                </Button>
              }
              excel={c20Excel}
              empty={!hasProgramUses}
            >
              <div className="sta-mini-stats sta-mini-stats--6 sta-mini-stats--flush">
                <div className="sta-mini-stat">
                  <div className="sta-mini-stat-label">사용수</div>
                  <div className="sta-mini-stat-value">
                    {fmtStatNumber(progMetrics.uses)}
                  </div>
                  <div className="sta-mini-stat-sub">
                    전체 사용의 {fmtRate(progMetrics.uses, baseTotalUses)}
                  </div>
                </div>
                <div className="sta-mini-stat">
                  <div className="sta-mini-stat-label">순사용자</div>
                  <div className="sta-mini-stat-value">
                    {fmtStatNumber(progMetrics.uniqueUsers)}
                  </div>
                  <div className="sta-mini-stat-sub">명</div>
                </div>
                <div className="sta-mini-stat">
                  <div className="sta-mini-stat-label">2회 이상 사용자</div>
                  <div className="sta-mini-stat-value">
                    {fmtStatNumber(progMetrics.repeatUsers)}
                  </div>
                  <div className="sta-mini-stat-sub">
                    순사용자의{' '}
                    {fmtRate(progMetrics.repeatUsers, progMetrics.uniqueUsers)}
                  </div>
                </div>
                <div className="sta-mini-stat">
                  <div className="sta-mini-stat-label">재사용자(30일 이상)</div>
                  <div className="sta-mini-stat-value">
                    {fmtStatNumber(progMetrics.reusers)}
                  </div>
                  <div className="sta-mini-stat-sub">
                    순사용자의{' '}
                    {fmtRate(progMetrics.reusers, progMetrics.uniqueUsers)}
                  </div>
                </div>
                <div className="sta-mini-stat">
                  <div className="sta-mini-stat-label">외국인 사용 비중</div>
                  <div className="sta-mini-stat-value">
                    {fmtRate(
                      progForeignUses,
                      progDomesticUses + progForeignUses
                    )}
                  </div>
                  <div className="sta-mini-stat-sub">
                    외국인 {fmtStatNumber(progForeignUses)}건 · 내국인{' '}
                    {fmtStatNumber(progDomesticUses)}건
                  </div>
                </div>
                <div className="sta-mini-stat">
                  <div className="sta-mini-stat-label">예상추정소비금액</div>
                  <div className="sta-mini-stat-value">
                    {fmtShortMoney(progAmounts.expected)}
                  </div>
                  <div className="sta-mini-stat-sub">
                    {fmtWon(progAmounts.expected)} · 동행자 포함
                  </div>
                </div>
              </div>
            </StatCard>
          </Col>
        </Row>

        {/* C21 · C22 2열 */}
        <Row gutter={[12, 12]}>
          <Col xs={24} lg={12}>
            <StatCard
              title="월별 사용수"
              sub="참여업체 합계"
              excel={c21Excel}
              empty={!hasProgramUses || c21Data.length === 0}
            >
              <ColumnChart data={c21Data} color={STAT_PRIMARY} />
            </StatCard>
          </Col>
          <Col xs={24} lg={12}>
            <StatCard
              title="내/외국인 사용수"
              excel={c22Excel}
              empty={!hasProgramUses}
            >
              <DonutChart data={c22Data} />
            </StatCard>
          </Col>
        </Row>

        {/* C23 한 줄 */}
        <Row gutter={[12, 12]}>
          <Col span={24}>
            <StatCard
              title="업체별 실적"
              sub="이름을 누르면 통계 전체를 그 업체만 보기 · 이용자수·재사용자는 그 업체 기준"
              excel={c23Excel}
              empty={c23Rows.length === 0}
            >
              <Table<C23Row>
                size="small"
                bordered
                className="sta-table"
                rowKey="partnerId"
                columns={c23Columns}
                dataSource={c23Rows}
                pagination={{
                  current: safeC23Page,
                  pageSize: PROGRAM_PAGE_SIZE,
                  showSizeChanger: false,
                  size: 'small',
                  hideOnSinglePage: true,
                  onChange: (next) => setC23Page(next),
                }}
                scroll={{ x: 'max-content' }}
                summary={() => (
                  <Table.Summary fixed>
                    <Table.Summary.Row>
                      <Table.Summary.Cell index={0}>
                        합계 ({fmtStatNumber(c23Rows.length)}곳)
                      </Table.Summary.Cell>
                      <Table.Summary.Cell index={1} />
                      <Table.Summary.Cell index={2} />
                      <Table.Summary.Cell index={3} />
                      <Table.Summary.Cell index={4} align="right">
                        {fmtStatNumber(progMetrics.uses)}
                      </Table.Summary.Cell>
                      <Table.Summary.Cell index={5} align="right">
                        {fmtRate(progMetrics.uses, progMetrics.uses)}
                      </Table.Summary.Cell>
                      <Table.Summary.Cell index={6} align="right">
                        {fmtStatNumber(progMetrics.uniqueUsers)}
                      </Table.Summary.Cell>
                      <Table.Summary.Cell index={7} align="right">
                        {fmtStatNumber(progMetrics.repeatUsers)}
                      </Table.Summary.Cell>
                      <Table.Summary.Cell index={8} align="right">
                        {fmtStatNumber(progMetrics.reusers)}
                      </Table.Summary.Cell>
                      <Table.Summary.Cell index={9} align="right">
                        {fmtStatNumber(progDomesticUses)}
                      </Table.Summary.Cell>
                      <Table.Summary.Cell index={10} align="right">
                        {fmtStatNumber(progForeignUses)}
                      </Table.Summary.Cell>
                      <Table.Summary.Cell index={11} align="right">
                        {fmtRate(
                          progForeignUses,
                          progDomesticUses + progForeignUses
                        )}
                      </Table.Summary.Cell>
                      <Table.Summary.Cell index={12} align="right">
                        {fmtStatNumber(progAmounts.expected)}
                      </Table.Summary.Cell>
                    </Table.Summary.Row>
                  </Table.Summary>
                )}
              />
            </StatCard>
          </Col>
        </Row>

        {/* C24 한 줄 */}
        <Row gutter={[12, 12]}>
          <Col span={24}>
            <StatCard
              title="업체 - 월별 사용수"
              sub="최근 월이 왼쪽 · 색이 진할수록 많음"
              excel={c24Excel}
              empty={
                !hasProgramUses ||
                c24Rows.length === 0 ||
                monthsDesc.length === 0
              }
            >
              <HeatTable<C24Row>
                fixedColumns={c24FixedColumns}
                valueColumns={monthColumns}
                rows={c24Rows}
                pageSize={PROGRAM_PAGE_SIZE}
                resetPageKey={program.programId}
              />
            </StatCard>
          </Col>
        </Row>
      </div>
    </>
  );
}
