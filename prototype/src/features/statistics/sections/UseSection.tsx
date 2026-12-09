import { Col, Row, Segmented, Table, type TableColumnsType } from 'antd';
import { useCallback, useMemo, useState } from 'react';
import {
  AGE_GROUP_ORDER,
  countBy,
  countByMulti,
  dayList,
  GENDER_ORDER,
  HOUR_LABELS,
  monthList,
  OWNER_TYPE_LABELS,
  OWNER_TYPE_ORDER,
  resolveEffectiveSpan,
  userMetrics,
  WEEKDAY_LABELS,
} from '../../../data/queries/statistics/metrics';
import type {
  AmountMetrics,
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
import {
  GENDER_COLORS,
  OWNER_TYPE_COLORS,
  STAT_PRIMARY,
} from '../charts/palette';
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
  amounts: AmountMetrics;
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

type C11Row = {
  code: string;
  name: string;
  uses: number;
  benefit: number;
  spend: number;
  expected: number;
};

type C10Mode = 'weekday' | 'hour';

const TRAILING_REGIONS = ['해외', '탈퇴회원', '미상'] as const;
const TRAILING_REGION_SET = new Set<string>(TRAILING_REGIONS);
const MUTED_AGE_SET = new Set<string>(['탈퇴회원', '미상']);

const C11_BASE_SUB =
  '고객혜택금액 = 제휴처별 고객혜택 단가 × 사용수 · 제휴처(고객)소비금액 = 소비 단가 × 사용수 · 예상추정소비금액 = 예상 소비 단가 × 사용수(동행자 소비 포함)';

/**
 * STA-01 섹션 ① 나우다 사용(인증) — 카드 C01~C11 (기획서 6.22.2절, T44·T45)
 */
export function UseSection({
  base,
  filter,
  filtered,
  metrics,
  amounts,
  onChangeFilter,
}: UseSectionProps) {
  const [c10Mode, setC10Mode] = useState<C10Mode>('weekday');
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

  // C07: 성별 사용수 — 도넛 (여성·남성·탈퇴회원, 탈퇴회원 회색, S-09)
  const c07Data = useMemo<DonutChartItem[]>(() => {
    if (!hasUses) return [];
    const genderCounts = countBy(filtered.useRows, (r) => r.gender);
    const items: DonutChartItem[] = GENDER_ORDER.map((g) => ({
      key: g,
      label: g,
      value: genderCounts.get(g) ?? 0,
      color: GENDER_COLORS[g],
      muted: g === '탈퇴회원',
    }));
    const unknownCount = genderCounts.get('미상') ?? 0;
    if (unknownCount > 0) {
      items.push({
        key: '미상',
        label: '미상',
        value: unknownCount,
        color: GENDER_COLORS['미상'],
        muted: true,
      });
    }
    return items;
  }, [hasUses, filtered.useRows]);

  const c07Total = useMemo(
    () => c07Data.reduce((acc, d) => acc + d.value, 0),
    [c07Data]
  );

  const c07Excel = useMemo<StatCardExcel>(
    () => ({
      sheet: '성별 사용수',
      header: ['성별', '사용수'],
      rows: c07Data.map((d) => [d.label, d.value]),
    }),
    [c07Data]
  );

  // C08: 지역 사용수 — 가로 막대 (많은 순, '해외'·'탈퇴회원'·'미상'은 회색으로 맨 뒤, S-11)
  const c08Data = useMemo<BarListItem[]>(() => {
    if (!hasUses) return [];
    const regionCounts = countBy(filtered.useRows, (r) => r.region);
    const normalItems: BarListItem[] = [];
    for (const [region, value] of regionCounts) {
      if (value <= 0 || TRAILING_REGION_SET.has(region)) continue;
      normalItems.push({
        key: region,
        label: region,
        value,
        muted: false,
      });
    }
    normalItems.sort((a, b) => {
      if (b.value !== a.value) return b.value - a.value;
      return a.label.localeCompare(b.label, 'ko');
    });

    const trailingItems: BarListItem[] = [];
    for (const region of TRAILING_REGIONS) {
      const value = regionCounts.get(region) ?? 0;
      if (value > 0) {
        trailingItems.push({
          key: region,
          label: region,
          value,
          muted: true,
        });
      }
    }

    return [...normalItems, ...trailingItems];
  }, [hasUses, filtered.useRows]);

  const c08Total = useMemo(
    () => c08Data.reduce((acc, d) => acc + d.value, 0),
    [c08Data]
  );

  const c08Excel = useMemo<StatCardExcel>(
    () => ({
      sheet: '지역 사용수',
      header: ['지역', '사용수'],
      rows: c08Data.map((d) => [d.label, d.value]),
    }),
    [c08Data]
  );

  // C09: 연령대 사용수 — 가로 막대 (연령 순, 탈퇴회원·미상 회색으로 맨 뒤, S-10)
  const c09Data = useMemo<BarListItem[]>(() => {
    if (!hasUses) return [];
    const ageCounts = countBy(filtered.useRows, (r) => r.ageGroup);
    const items: BarListItem[] = [];
    for (const ageGroup of AGE_GROUP_ORDER) {
      const value = ageCounts.get(ageGroup) ?? 0;
      const isMuted = MUTED_AGE_SET.has(ageGroup);
      if (isMuted && value === 0) continue;
      items.push({
        key: ageGroup,
        label: ageGroup,
        value,
        muted: isMuted,
      });
    }
    return items;
  }, [hasUses, filtered.useRows]);

  const c09Total = useMemo(
    () => c09Data.reduce((acc, d) => acc + d.value, 0),
    [c09Data]
  );

  const c09Excel = useMemo<StatCardExcel>(
    () => ({
      sheet: '연령대 사용수',
      header: ['연령대', '사용수'],
      rows: c09Data.map((d) => [d.label, d.value]),
    }),
    [c09Data]
  );

  // C10: 요일별 / 시간대별 사용수 — 세로 막대 (Segmented 전환)
  const c10Title = c10Mode === 'weekday' ? '요일별 사용수' : '시간대별 사용수';
  const c10Sub =
    c10Mode === 'weekday' ? '인증 일자 기준' : '인증 시각 기준(0~23시)';

  const c10Data = useMemo<ColumnChartItem[]>(() => {
    if (!hasUses) return [];
    if (c10Mode === 'weekday') {
      const counts = new Array<number>(7).fill(0);
      for (const row of filtered.useRows) {
        if (row.weekday >= 0 && row.weekday < 7) {
          counts[row.weekday] += 1;
        }
      }
      return WEEKDAY_LABELS.map((label, idx) => ({
        key: String(idx),
        label,
        tooltipLabel: label,
        value: counts[idx],
      }));
    }

    const counts = new Array<number>(24).fill(0);
    for (const row of filtered.useRows) {
      if (row.hour >= 0 && row.hour < 24) {
        counts[row.hour] += 1;
      }
    }
    return HOUR_LABELS.map((label, hour) => ({
      key: String(hour),
      label,
      tooltipLabel: label,
      value: counts[hour],
    }));
  }, [hasUses, c10Mode, filtered.useRows]);

  const c10Total = useMemo(
    () => c10Data.reduce((acc, d) => acc + d.value, 0),
    [c10Data]
  );

  const c10Excel = useMemo<StatCardExcel>(
    () => ({
      sheet: c10Title,
      header: ['구분', '사용수'],
      rows: c10Data.map((d) => [d.label, d.value]),
    }),
    [c10Title, c10Data]
  );

  // C11: 카테고리별 금액(추정) — 표 (사용 0인 분류 제외, 합계 행 '총 합계')
  const c11Rows = useMemo<C11Row[]>(() => {
    if (!hasUses) return [];
    const orderIdx = new Map<string, number>();
    base.categoryOptions.forEach((opt, idx) => orderIdx.set(opt.code, idx));

    const map = new Map<string, C11Row>();
    for (const row of filtered.useRows) {
      for (const code of row.categories) {
        let entry = map.get(code);
        if (!entry) {
          entry = {
            code,
            name: base.categoryNameMap.get(code) ?? code,
            uses: 0,
            benefit: 0,
            spend: 0,
            expected: 0,
          };
          map.set(code, entry);
        }
        entry.uses += 1;
        entry.benefit += row.benefitAmt;
        entry.spend += row.spendAmt;
        entry.expected += row.expectedAmt;
      }
    }

    return Array.from(map.values())
      .filter((r) => r.uses > 0)
      .sort((a, b) => {
        if (b.uses !== a.uses) return b.uses - a.uses;
        const ia = orderIdx.get(a.code) ?? 999;
        const ib = orderIdx.get(b.code) ?? 999;
        if (ia !== ib) return ia - ib;
        return a.name.localeCompare(b.name, 'ko');
      });
  }, [hasUses, filtered.useRows, base.categoryOptions, base.categoryNameMap]);

  const c11Sub =
    amounts.missingPriceUses > 0
      ? `${C11_BASE_SUB} · 단가 미입력 제휴처의 사용 ${fmtStatNumber(amounts.missingPriceUses)}건(0원으로 계산)`
      : C11_BASE_SUB;

  const c11Columns = useMemo<TableColumnsType<C11Row>>(
    () => [
      {
        title: '구분',
        dataIndex: 'name',
        key: 'name',
        sorter: (a, b) => a.name.localeCompare(b.name, 'ko'),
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
        title: '고객혜택금액(추정)',
        dataIndex: 'benefit',
        key: 'benefit',
        align: 'right',
        sorter: (a, b) => a.benefit - b.benefit,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '제휴처(고객)소비금액(추정)',
        dataIndex: 'spend',
        key: 'spend',
        align: 'right',
        sorter: (a, b) => a.spend - b.spend,
        render: (v: number) => fmtStatNumber(v),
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
    []
  );

  const c11Excel = useMemo<StatCardExcel>(() => {
    const header = [
      '카테고리',
      '사용수',
      '고객혜택금액',
      '제휴처소비금액',
      '예상추정소비금액',
    ];
    if (!hasUses || c11Rows.length === 0) {
      return { sheet: '카테고리별 금액(추정)', header, rows: [] };
    }
    return {
      sheet: '카테고리별 금액(추정)',
      header,
      rows: [
        ...c11Rows.map((r) => [r.name, r.uses, r.benefit, r.spend, r.expected]),
        ['총 합계', metrics.uses, amounts.benefit, amounts.spend, amounts.expected],
      ],
    };
  }, [hasUses, c11Rows, metrics.uses, amounts]);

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

      {/* C05 · C06 · C07 3열 */}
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
        <Col xs={24} lg={8}>
          <StatCard
            title="성별 사용수"
            sub="가입정보와 연결한 성별"
            excel={c07Excel}
            empty={!hasUses || c07Total === 0}
          >
            <DonutChart data={c07Data} />
          </StatCard>
        </Col>
      </Row>

      {/* C08 · C09 · C10 3열 */}
      <Row gutter={[12, 12]}>
        <Col xs={24} lg={8}>
          <StatCard
            title="지역 사용수"
            sub="가입자 거주 지역"
            excel={c08Excel}
            empty={!hasUses || c08Total === 0}
          >
            <BarList
              data={c08Data}
              color={STAT_PRIMARY}
              maxHeight={296}
            />
          </StatCard>
        </Col>
        <Col xs={24} lg={8}>
          <StatCard
            title="연령대 사용수"
            sub="가입 시 연령대"
            excel={c09Excel}
            empty={!hasUses || c09Total === 0}
          >
            <BarList data={c09Data} color={STAT_PRIMARY} />
          </StatCard>
        </Col>
        <Col xs={24} lg={8}>
          <StatCard
            title={c10Title}
            sub={c10Sub}
            extra={
              <Segmented<C10Mode>
                size="small"
                aria-label="요일 또는 시간대 전환"
                value={c10Mode}
                onChange={setC10Mode}
                options={[
                  { label: '요일', value: 'weekday' },
                  { label: '시간', value: 'hour' },
                ]}
              />
            }
            excel={c10Excel}
            empty={!hasUses || c10Total === 0}
          >
            <ColumnChart data={c10Data} color={STAT_PRIMARY} />
          </StatCard>
        </Col>
      </Row>

      {/* C11 한 줄 */}
      <Row gutter={[12, 12]}>
        <Col span={24}>
          <StatCard
            title="카테고리별 금액(추정)"
            sub={c11Sub}
            excel={c11Excel}
            empty={!hasUses || c11Rows.length === 0}
          >
            <Table<C11Row>
              size="small"
              bordered
              className="sta-table"
              rowKey="code"
              columns={c11Columns}
              dataSource={c11Rows}
              pagination={false}
              scroll={{ x: 'max-content' }}
              summary={() => (
                <Table.Summary fixed>
                  <Table.Summary.Row>
                    <Table.Summary.Cell index={0}>총 합계</Table.Summary.Cell>
                    <Table.Summary.Cell index={1} align="right">
                      {fmtStatNumber(metrics.uses)}
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={2} align="right">
                      {fmtStatNumber(amounts.benefit)}
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={3} align="right">
                      {fmtStatNumber(amounts.spend)}
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={4} align="right">
                      {fmtStatNumber(amounts.expected)}
                    </Table.Summary.Cell>
                  </Table.Summary.Row>
                </Table.Summary>
              )}
            />
          </StatCard>
        </Col>
      </Row>
    </div>
  );
}
