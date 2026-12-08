import { Col, Row, Table, type TableColumnsType } from 'antd';
import { useCallback, useMemo } from 'react';
import {
  countBy,
  countByMulti,
  dayList,
  monthList,
  OWNER_TYPE_LABELS,
  OWNER_TYPE_ORDER,
  resolveEffectiveSpan,
  userMetrics,
} from '../../../data/queries/statistics/metrics';
import type {
  FilteredStatResult,
  StatBase,
  StatFilter,
  StatOwnerFilterValue,
  UseRow,
  UserMetrics,
} from '../../../data/queries/statistics/types';
import { BarList, type BarListItem } from '../charts/BarList';
import { ColumnChart, type ColumnChartItem } from '../charts/ColumnChart';
import { DonutChart, type DonutChartItem } from '../charts/DonutChart';
import { LineChart, type LineChartItem } from '../charts/LineChart';
import { OWNER_TYPE_COLORS, STAT_PRIMARY } from '../charts/palette';
import { StatCard } from '../StatCard';
import {
  fmtRate,
  fmtStatNumber,
  rateNumber,
  type StatCardExcel,
} from '../statFormat';

export type UseSectionProps = {
  base: StatBase;
  filter: StatFilter;
  filtered: FilteredStatResult;
  metrics: UserMetrics;
  onChangeFilter: (next: StatFilter) => void;
};

type C01Row = {
  ym: string;
  ymDisplay: string;
  uses: number;
  uniqueUsers: number;
  repeatUsers: number;
  repeatRate: number;
  reusers: number;
  reuserRate: number;
};

type C02Row = {
  ym: string;
  ymDisplay: string;
  newJoins: number;
  cumJoins: number;
  uses: number;
  useRate: number;
  uniqueUsers: number;
  userRate: number;
};

/**
 * STA-01 섹션 ① 나우다 사용(인증) — 카드 C01~C06 (기획서 6.22.2절, T44)
 * - C07~C11은 T45에서 이 파일에 추가한다.
 */
export function UseSection({
  base,
  filter,
  filtered,
  metrics,
  onChangeFilter,
}: UseSectionProps) {
  const hasUses = filtered.useRows.length > 0;
  const joinCount = filtered.joinRows.length;

  // 기간 내 월 목록 (과거 → 최근 오름차순, S-19)
  const monthsAsc = useMemo(
    () => monthList(filter, base.useRange, base.today),
    [filter, base.useRange, base.today]
  );

  // 월별 사용 행 묶기
  const useRowsByMonth = useMemo(() => {
    const map = new Map<string, UseRow[]>();
    for (const row of filtered.useRows) {
      const list = map.get(row.month);
      if (list) list.push(row);
      else map.set(row.month, [row]);
    }
    return map;
  }, [filtered.useRows]);

  // C01: 재사용 지표 (월별 행, 최근 월 위)
  const c01Rows = useMemo<C01Row[]>(() => {
    if (!hasUses) return [];
    const desc = [...monthsAsc].reverse();
    return desc.map((m) => {
      const rows = useRowsByMonth.get(m.ym) ?? [];
      const mm = userMetrics(rows, filtered.lookbackRows);
      return {
        ym: m.ym,
        ymDisplay: m.partial ? `${m.ym} (일부)` : m.ym,
        uses: mm.uses,
        uniqueUsers: mm.uniqueUsers,
        repeatUsers: mm.repeatUsers,
        repeatRate: mm.uniqueUsers > 0 ? mm.repeatUsers / mm.uniqueUsers : -1,
        reusers: mm.reusers,
        reuserRate: mm.uniqueUsers > 0 ? mm.reusers / mm.uniqueUsers : -1,
      };
    });
  }, [hasUses, monthsAsc, useRowsByMonth, filtered.lookbackRows]);

  const c01PeriodLabel = useMemo(() => {
    if (monthsAsc.length > 0) {
      return `${monthsAsc[0].start}~${monthsAsc[monthsAsc.length - 1].end}`;
    }
    const span = resolveEffectiveSpan(filter, base.useRange);
    return span ? `${span.min}~${span.max}` : '전체';
  }, [monthsAsc, filter, base.useRange]);

  const c01Excel = useMemo<StatCardExcel>(() => {
    const header = [
      '구분',
      '사용수',
      '순사용자',
      '2회 이상 사용자',
      '2회 이상 비율(%)',
      '재사용자(30일 이상)',
      '재사용 비율(%)',
    ];
    if (!hasUses) {
      return { sheet: '재사용 지표', header, rows: [] };
    }
    const firstRow: Array<string | number | null> = [
      c01PeriodLabel,
      metrics.uses,
      metrics.uniqueUsers,
      metrics.repeatUsers,
      rateNumber(metrics.repeatUsers, metrics.uniqueUsers),
      metrics.reusers,
      rateNumber(metrics.reusers, metrics.uniqueUsers),
    ];
    const monthlyRows = c01Rows.map((r) => [
      r.ymDisplay,
      r.uses,
      r.uniqueUsers,
      r.repeatUsers,
      rateNumber(r.repeatUsers, r.uniqueUsers),
      r.reusers,
      rateNumber(r.reusers, r.uniqueUsers),
    ]);
    return {
      sheet: '재사용 지표',
      header,
      rows: [firstRow, ...monthlyRows],
    };
  }, [hasUses, c01PeriodLabel, metrics, c01Rows]);

  const c01Columns = useMemo<TableColumnsType<C01Row>>(
    () => [
      {
        title: '연월',
        dataIndex: 'ymDisplay',
        key: 'ym',
        sorter: (a, b) => a.ym.localeCompare(b.ym),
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
        title: '순사용자',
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
        title: '비율',
        key: 'repeatRate',
        align: 'right',
        sorter: (a, b) => a.repeatRate - b.repeatRate,
        render: (_: unknown, r: C01Row) => fmtRate(r.repeatUsers, r.uniqueUsers),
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
        title: '비율',
        key: 'reuserRate',
        align: 'right',
        sorter: (a, b) => a.reuserRate - b.reuserRate,
        render: (_: unknown, r: C01Row) => fmtRate(r.reusers, r.uniqueUsers),
      },
    ],
    []
  );

  // C02: 월별 가입자 대비 사용수·이용자수 (최근 월 위, 12행씩)
  const c02Rows = useMemo<C02Row[]>(() => {
    if (!hasUses) return [];
    const fgSet = new Set(filter.fgs);
    const fgJoinDates = base.joinRows
      .filter((j) => fgSet.size === 0 || fgSet.has(j.frgnYn))
      .map((j) => j.date);

    const newJoinByMonth = countBy(filtered.joinRows, (j) => j.month);
    const c01Map = new Map(c01Rows.map((r) => [r.ym, r]));
    const desc = [...monthsAsc].reverse();

    return desc.map((m) => {
      const c01 = c01Map.get(m.ym);
      const uses = c01?.uses ?? 0;
      const uniqueUsers = c01?.uniqueUsers ?? 0;
      const newJoins = newJoinByMonth.get(m.ym) ?? 0;
      let cumJoins = 0;
      for (const joinDate of fgJoinDates) {
        if (joinDate <= m.monthEnd) cumJoins += 1;
      }
      return {
        ym: m.ym,
        ymDisplay: m.partial ? `${m.ym} (일부)` : m.ym,
        newJoins,
        cumJoins,
        uses,
        useRate: cumJoins > 0 ? uses / cumJoins : -1,
        uniqueUsers,
        userRate: cumJoins > 0 ? uniqueUsers / cumJoins : -1,
      };
    });
  }, [hasUses, filter.fgs, base.joinRows, filtered.joinRows, c01Rows, monthsAsc]);

  const c02Excel = useMemo<StatCardExcel>(() => {
    const header = [
      '연월',
      '신규 가입자',
      '누적 가입자(월말)',
      '사용수',
      '사용수/가입자(%)',
      '이용자수(중복제거)',
      '이용자수/가입자(%)',
    ];
    return {
      sheet: '월별 가입자 대비 사용수·이용자수',
      header,
      rows: c02Rows.map((r) => [
        r.ymDisplay,
        r.newJoins,
        r.cumJoins,
        r.uses,
        rateNumber(r.uses, r.cumJoins),
        r.uniqueUsers,
        rateNumber(r.uniqueUsers, r.cumJoins),
      ]),
    };
  }, [c02Rows]);

  const c02Columns = useMemo<TableColumnsType<C02Row>>(
    () => [
      {
        title: '연월',
        dataIndex: 'ymDisplay',
        key: 'ym',
        sorter: (a, b) => a.ym.localeCompare(b.ym),
      },
      {
        title: '신규 가입자',
        dataIndex: 'newJoins',
        key: 'newJoins',
        align: 'right',
        sorter: (a, b) => a.newJoins - b.newJoins,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '누적 가입자(월말)',
        dataIndex: 'cumJoins',
        key: 'cumJoins',
        align: 'right',
        sorter: (a, b) => a.cumJoins - b.cumJoins,
        render: (v: number) => fmtStatNumber(v),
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
        title: '가입자 대비',
        key: 'usePerJoin',
        align: 'right',
        sorter: (a, b) => a.useRate - b.useRate,
        render: (_: unknown, r: C02Row) => fmtRate(r.uses, r.cumJoins),
      },
      {
        title: '이용자수(중복제거)',
        dataIndex: 'uniqueUsers',
        key: 'uniqueUsers',
        align: 'right',
        sorter: (a, b) => a.uniqueUsers - b.uniqueUsers,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '가입자 대비',
        key: 'userPerJoin',
        align: 'right',
        sorter: (a, b) => a.userRate - b.userRate,
        render: (_: unknown, r: C02Row) => fmtRate(r.uniqueUsers, r.cumJoins),
      },
    ],
    []
  );

  // C03: 기간 사용수 (월별 세로 막대, 왼쪽이 과거)
  const c03Data = useMemo<ColumnChartItem[]>(() => {
    if (!hasUses) return [];
    return monthsAsc.map((m) => ({
      key: m.ym,
      label: m.ym,
      tooltipLabel: m.label,
      value: useRowsByMonth.get(m.ym)?.length ?? 0,
    }));
  }, [hasUses, monthsAsc, useRowsByMonth]);

  const c03Total = useMemo(
    () => c03Data.reduce((acc, d) => acc + d.value, 0),
    [c03Data]
  );

  const c03Excel = useMemo<StatCardExcel>(
    () => ({
      sheet: '기간 사용수',
      header: ['연월', '사용수'],
      rows: c03Data.map((d) => [d.key, d.value]),
    }),
    [c03Data]
  );

  // C04: 일자별 사용 추이 (기간 안 모든 날짜, 0 포함)
  const c04Data = useMemo<LineChartItem[]>(() => {
    if (!hasUses) return [];
    const days = dayList(filter, base.useRange);
    const dayCounts = countBy(filtered.useRows, (r) => r.date);
    return days.map((date) => ({
      date,
      value: dayCounts.get(date) ?? 0,
    }));
  }, [hasUses, filter, base.useRange, filtered.useRows]);

  const c04Total = useMemo(
    () => c04Data.reduce((acc, d) => acc + d.value, 0),
    [c04Data]
  );

  const c04Excel = useMemo<StatCardExcel>(
    () => ({
      sheet: '일자별 사용 추이',
      header: ['일자', '사용수'],
      rows: c04Data.map((d) => [d.date, d.value]),
    }),
    [c04Data]
  );

  // C05: 공영/민영 사용수(인증수) — 도넛, 조각·범례 클릭 시 ①-4 토글
  const c05Data = useMemo<DonutChartItem[]>(() => {
    if (!hasUses) return [];
    const ownerCounts = countBy(filtered.useRows, (r) => r.ownerType);
    return OWNER_TYPE_ORDER.map((ownerKey) => ({
      key: ownerKey,
      label: OWNER_TYPE_LABELS[ownerKey],
      value: ownerCounts.get(ownerKey) ?? 0,
      color: OWNER_TYPE_COLORS[ownerKey],
      muted: ownerKey === 'none',
      active: filter.ownerTypes.includes(ownerKey),
    }));
  }, [hasUses, filtered.useRows, filter.ownerTypes]);

  const c05Total = useMemo(
    () => c05Data.reduce((acc, d) => acc + d.value, 0),
    [c05Data]
  );

  const c05Excel = useMemo<StatCardExcel>(
    () => ({
      sheet: '공영/민영 사용수(인증수)',
      header: ['구분', '사용수'],
      rows: c05Data.map((d) => [d.label, d.value]),
    }),
    [c05Data]
  );

  const handleToggleOwnerType = useCallback(
    (item: DonutChartItem) => {
      const ownerKey = item.key as StatOwnerFilterValue;
      const exists = filter.ownerTypes.includes(ownerKey);
      const nextOwners = exists
        ? filter.ownerTypes.filter((v) => v !== ownerKey)
        : [...filter.ownerTypes, ownerKey];
      onChangeFilter({ ...filter, ownerTypes: nextOwners });
    },
    [filter, onChangeFilter]
  );

  // C06: 카테고리 사용수 — 가로 막대(많은 순), 클릭 시 ①-5 토글
  const c06Data = useMemo<BarListItem[]>(() => {
    if (!hasUses) return [];
    const catCounts = countByMulti(filtered.useRows, (r) => r.categories);
    const orderIdx = new Map<string, number>();
    base.categoryOptions.forEach((opt, idx) => orderIdx.set(opt.code, idx));

    const codeSet = new Set<string>();
    for (const [code, cnt] of catCounts) {
      if (cnt > 0) codeSet.add(code);
    }
    for (const selected of filter.categories) {
      codeSet.add(selected);
    }

    return Array.from(codeSet)
      .map((code) => ({
        key: code,
        label: base.categoryNameMap.get(code) ?? code,
        value: catCounts.get(code) ?? 0,
        active: filter.categories.includes(code),
      }))
      .sort((a, b) => {
        if (b.value !== a.value) return b.value - a.value;
        const ia = orderIdx.get(a.key) ?? 999;
        const ib = orderIdx.get(b.key) ?? 999;
        if (ia !== ib) return ia - ib;
        return a.key.localeCompare(b.key);
      });
  }, [
    hasUses,
    filtered.useRows,
    base.categoryOptions,
    base.categoryNameMap,
    filter.categories,
  ]);

  const c06Total = useMemo(
    () => c06Data.reduce((acc, d) => acc + d.value, 0),
    [c06Data]
  );

  const c06Excel = useMemo<StatCardExcel>(
    () => ({
      sheet: '카테고리 사용수',
      header: ['카테고리', '사용수'],
      rows: c06Data.map((d) => [d.label, d.value]),
    }),
    [c06Data]
  );

  const handleToggleCategory = useCallback(
    (item: BarListItem) => {
      const catCode = item.key;
      const exists = filter.categories.includes(catCode);
      const nextCats = exists
        ? filter.categories.filter((c) => c !== catCode)
        : [...filter.categories, catCode];
      onChangeFilter({ ...filter, categories: nextCats });
    },
    [filter, onChangeFilter]
  );

  return (
    <div className="sta-section-body">
      {/* C01 한 줄 */}
      <Row gutter={[12, 12]}>
        <Col span={24}>
          <StatCard
            title="재사용 지표"
            sub="같은 날·같은 제휴처는 1회 · 재사용 = 직전 사용일과 30일 이상 간격(기간 이전 기록 포함)"
            excel={c01Excel}
            empty={!hasUses}
          >
            <div className="sta-mini-stats sta-mini-stats--4">
              <div className="sta-mini-stat">
                <div className="sta-mini-stat-label">전체 인증건수</div>
                <div className="sta-mini-stat-value">
                  {fmtStatNumber(metrics.uses)}
                </div>
                <div className="sta-mini-stat-sub">건</div>
              </div>
              <div className="sta-mini-stat">
                <div className="sta-mini-stat-label">이용자수(중복제거)</div>
                <div className="sta-mini-stat-value">
                  {fmtStatNumber(metrics.uniqueUsers)}
                </div>
                <div className="sta-mini-stat-sub">
                  가입자 대비 {fmtRate(metrics.uniqueUsers, joinCount)}
                </div>
              </div>
              <div className="sta-mini-stat">
                <div className="sta-mini-stat-label">2회 이상 사용자</div>
                <div className="sta-mini-stat-value">
                  {fmtStatNumber(metrics.repeatUsers)}
                </div>
                <div className="sta-mini-stat-sub">
                  명 · 이용자의 {fmtRate(metrics.repeatUsers, metrics.uniqueUsers)}
                </div>
              </div>
              <div className="sta-mini-stat">
                <div className="sta-mini-stat-label">재사용자(30일 이상 간격)</div>
                <div className="sta-mini-stat-value">
                  {fmtStatNumber(metrics.reusers)}
                </div>
                <div className="sta-mini-stat-sub">
                  명 · 이용자의 {fmtRate(metrics.reusers, metrics.uniqueUsers)}
                </div>
              </div>
            </div>

            <Table<C01Row>
              size="small"
              bordered
              className="sta-table"
              rowKey="ym"
              columns={c01Columns}
              dataSource={c01Rows}
              pagination={{
                pageSize: 6,
                showSizeChanger: false,
                size: 'small',
                hideOnSinglePage: true,
              }}
              scroll={{ x: 'max-content' }}
            />
          </StatCard>
        </Col>
      </Row>

      {/* C02 한 줄 */}
      <Row gutter={[12, 12]}>
        <Col span={24}>
          <StatCard
            title="월별 가입자 대비 사용수·이용자수"
            sub="가입자 = 그 달 말까지 누적 가입자(내/외국인 필터만 적용) · 이용자수는 같은 달 중복 제거 · 진행 중인 달은 그날까지"
            excel={c02Excel}
            empty={!hasUses}
          >
            <Table<C02Row>
              size="small"
              bordered
              className="sta-table"
              rowKey="ym"
              columns={c02Columns}
              dataSource={c02Rows}
              pagination={{
                pageSize: 12,
                showSizeChanger: false,
                size: 'small',
                hideOnSinglePage: true,
              }}
              scroll={{ x: 'max-content' }}
            />
          </StatCard>
        </Col>
      </Row>

      {/* C03 · C04 2열 */}
      <Row gutter={[12, 12]}>
        <Col xs={24} lg={12}>
          <StatCard
            title="기간 사용수"
            sub="월별 인증 건수"
            excel={c03Excel}
            empty={!hasUses || c03Total === 0}
          >
            <ColumnChart data={c03Data} color={STAT_PRIMARY} />
          </StatCard>
        </Col>
        <Col xs={24} lg={12}>
          <StatCard
            title="일자별 사용 추이"
            sub="하루 인증 건수 · 마우스를 올리면 값 표시"
            excel={c04Excel}
            empty={!hasUses || c04Total === 0}
          >
            <LineChart data={c04Data} color={STAT_PRIMARY} />
          </StatCard>
        </Col>
      </Row>

      {/* C05 · C06 · (C07 자리는 T45) 3열 */}
      <Row gutter={[12, 12]}>
        <Col xs={24} lg={8}>
          <StatCard
            title="공영/민영 사용수(인증수)"
            sub="항목을 누르면 필터"
            excel={c05Excel}
            empty={!hasUses || c05Total === 0}
          >
            <DonutChart
              data={c05Data}
              onItemClick={handleToggleOwnerType}
            />
          </StatCard>
        </Col>
        <Col xs={24} lg={8}>
          <StatCard
            title="카테고리 사용수"
            sub="항목을 누르면 필터 · 분류가 2개인 제휴처는 두 분류에 모두 셉니다"
            excel={c06Excel}
            empty={!hasUses || c06Total === 0}
          >
            <BarList
              data={c06Data}
              color={STAT_PRIMARY}
              onItemClick={handleToggleCategory}
            />
          </StatCard>
        </Col>
      </Row>
    </div>
  );
}
