import { Col, Row, Segmented } from 'antd';
import { useMemo, useState } from 'react';
import {
  dayList,
  monthList,
  OWNER_TYPE_LABELS,
  OWNER_TYPE_ORDER,
  trailingDayList,
} from '../../../data/queries/statistics/metrics';
import type {
  FilteredStatResult,
  StatBase,
  StatFilter,
  StatOwnerFilterValue,
} from '../../../data/queries/statistics/types';
import {
  HeatTable,
  type HeatColumn,
  type HeatFixedColumn,
  type HeatTableRowBase,
} from '../charts/HeatTable';
import { PartnerLink } from '../PartnerLink';
import { StatCard } from '../StatCard';
import type { StatCardExcel } from '../statFormat';

export type PivotSectionProps = {
  base: StatBase;
  filter: StatFilter;
  filtered: FilteredStatResult;
  onSelectPartner: (partnerName: string) => void;
};

type DayWindow = 7 | 14 | 31;

type C16Row = HeatTableRowBase & {
  partnerId: string;
  partnerName: string;
  categoryText: string;
  ownerLabel: string;
  total: number;
};

type C17Row = HeatTableRowBase & {
  partnerId: string;
  partnerName: string;
  total: number;
};

type SimpleHeatRow = HeatTableRowBase & {
  label: string;
  total: number;
};

const PIVOT_PAGE_SIZE = 20;

/** 'YYYY-MM-DD' → 'M.D.' 표시 (C17 날짜 칸) */
function formatShortMonthDay(isoDate: string): string {
  const m = Number(isoDate.slice(5, 7));
  const d = Number(isoDate.slice(8, 10));
  if (!Number.isInteger(m) || !Number.isInteger(d)) return isoDate;
  return `${m}.${d}.`;
}

/**
 * STA-01 섹션 ⑤ 월별·일자별 표 — 카드 C16~C19 (기획서 6.22.2절 섹션 ⑤, T46)
 * - 배치: C16 한 줄 / C17 한 줄 / C18·C19 2열
 * - 최근 월·날짜가 왼쪽, 엑셀 월 열은 'YYYY-MM' · 일자 열은 'YYYY-MM-DD'
 */
export function PivotSection({
  base,
  filter,
  filtered,
  onSelectPartner,
}: PivotSectionProps) {
  const [c17Days, setC17Days] = useState<DayWindow>(14);
  const hasUses = filtered.useRows.length > 0;

  // 기간 안 월 목록 (최근 월이 왼쪽)
  const monthsDesc = useMemo(() => {
    const asc = monthList(filter, base.useRange, base.today);
    return [...asc].reverse();
  }, [filter, base.useRange, base.today]);

  const monthColumns = useMemo<HeatColumn[]>(
    () =>
      monthsDesc.map((m) => ({
        key: m.ym,
        label: m.label,
        tooltip: m.partial ? `${m.label} (${m.start} ~ ${m.end}, 일부)` : m.label,
        width: 108,
      })),
    [monthsDesc]
  );

  // ── C16 제휴처 - 월별 사용수 ─────────────────────────────────────
  const c16Rows = useMemo<C16Row[]>(() => {
    if (!hasUses || monthsDesc.length === 0) return [];
    const map = new Map<string, C16Row>();

    for (const row of filtered.useRows) {
      let entry = map.get(row.partnerId);
      if (!entry) {
        entry = {
          key: row.partnerId,
          partnerId: row.partnerId,
          partnerName: row.partnerName,
          categoryText: row.categoryNames.join(', '),
          ownerLabel: row.ownerLabel,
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
  }, [hasUses, monthsDesc.length, filtered.useRows]);

  const c16FixedColumns = useMemo<HeatFixedColumn<C16Row>[]>(
    () => [
      {
        key: 'partnerName',
        title: '제휴처명',
        width: 180,
        fixed: true,
        sorter: (a, b) => a.partnerName.localeCompare(b.partnerName, 'ko'),
        render: (r) => (
          <PartnerLink name={r.partnerName} onSelect={onSelectPartner} />
        ),
      },
      {
        key: 'categoryText',
        title: '카테고리',
        width: 115,
        fixed: false,
        sorter: (a, b) => a.categoryText.localeCompare(b.categoryText, 'ko'),
        render: (r) => r.categoryText,
      },
      {
        key: 'ownerLabel',
        title: '공영/민영',
        width: 78,
        fixed: false,
        sorter: (a, b) => a.ownerLabel.localeCompare(b.ownerLabel, 'ko'),
        render: (r) => r.ownerLabel,
      },
    ],
    [onSelectPartner]
  );

  const c16Excel = useMemo<StatCardExcel>(() => {
    const header = [
      '제휴처명',
      '카테고리',
      '공영/민영',
      ...monthsDesc.map((m) => m.ym),
    ];
    if (!hasUses || c16Rows.length === 0 || monthsDesc.length === 0) {
      return { sheet: '제휴처 - 월별 사용수', header, rows: [] };
    }
    return {
      sheet: '제휴처 - 월별 사용수',
      header,
      rows: c16Rows.map((r) => [
        r.partnerName,
        r.categoryText,
        r.ownerLabel,
        ...monthsDesc.map((m) => r.values[m.ym] ?? 0),
      ]),
    };
  }, [hasUses, c16Rows, monthsDesc]);

  // ── C17 제휴처 - 일자별 사용수 ───────────────────────────────────
  const c17EndDate = useMemo<string | null>(() => {
    if (filter.to) return filter.to;
    if (filter.years.length > 0 || filter.months.length > 0) {
      const days = dayList(filter, base.useRange);
      if (days.length > 0) return days[days.length - 1];
    }
    return base.useRange?.max ?? null;
  }, [filter, base.useRange]);

  const c17DayList = useMemo(
    () => (c17EndDate ? trailingDayList(c17EndDate, c17Days) : []),
    [c17EndDate, c17Days]
  );

  const c17Columns = useMemo<HeatColumn[]>(
    () =>
      c17DayList.map((iso) => ({
        key: iso,
        label: formatShortMonthDay(iso),
        tooltip: iso,
        width: c17Days === 31 ? 60 : 66,
      })),
    [c17DayList, c17Days]
  );

  const c17Rows = useMemo<C17Row[]>(() => {
    if (!hasUses || c17DayList.length === 0) return [];
    const daySet = new Set(c17DayList);
    const map = new Map<string, C17Row>();

    for (const row of filtered.useRows) {
      if (!daySet.has(row.date)) continue;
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
      entry.values[row.date] = (entry.values[row.date] ?? 0) + 1;
      entry.total += 1;
    }

    return Array.from(map.values()).sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      return a.partnerName.localeCompare(b.partnerName, 'ko');
    });
  }, [hasUses, c17DayList, filtered.useRows]);

  const c17FixedColumns = useMemo<HeatFixedColumn<C17Row>[]>(
    () => [
      {
        key: 'partnerName',
        title: '제휴처명',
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

  const c17Excel = useMemo<StatCardExcel>(() => {
    const header = ['제휴처명', ...c17DayList];
    if (!hasUses || c17Rows.length === 0 || c17DayList.length === 0) {
      return { sheet: '제휴처 - 일자별 사용수', header, rows: [] };
    }
    return {
      sheet: '제휴처 - 일자별 사용수',
      header,
      rows: c17Rows.map((r) => [
        r.partnerName,
        ...c17DayList.map((d) => r.values[d] ?? 0),
      ]),
    };
  }, [hasUses, c17Rows, c17DayList]);

  // ── C18 공영/민영 - 월별 사용수 ──────────────────────────────────
  const c18Rows = useMemo<SimpleHeatRow[]>(() => {
    if (!hasUses || monthsDesc.length === 0) return [];
    const byOwner = new Map<StatOwnerFilterValue, Record<string, number>>();
    for (const owner of OWNER_TYPE_ORDER) {
      byOwner.set(owner, {});
    }

    for (const row of filtered.useRows) {
      const bucket = byOwner.get(row.ownerType);
      if (bucket) {
        bucket[row.month] = (bucket[row.month] ?? 0) + 1;
      }
    }

    return OWNER_TYPE_ORDER.map((owner) => {
      const values = byOwner.get(owner) ?? {};
      const total = Object.values(values).reduce((sum, v) => sum + v, 0);
      return {
        key: owner,
        label: OWNER_TYPE_LABELS[owner],
        values,
        total,
      };
    });
  }, [hasUses, monthsDesc.length, filtered.useRows]);

  const c18FixedColumns = useMemo<HeatFixedColumn<SimpleHeatRow>[]>(
    () => [
      {
        key: 'label',
        title: '구분',
        width: 96,
        fixed: true,
        sorter: (a, b) => a.label.localeCompare(b.label, 'ko'),
        render: (r) => r.label,
      },
    ],
    []
  );

  const c18Excel = useMemo<StatCardExcel>(() => {
    const header = ['구분', ...monthsDesc.map((m) => m.ym)];
    if (!hasUses || c18Rows.length === 0 || monthsDesc.length === 0) {
      return { sheet: '공영/민영 - 월별 사용수', header, rows: [] };
    }
    return {
      sheet: '공영/민영 - 월별 사용수',
      header,
      rows: c18Rows.map((r) => [
        r.label,
        ...monthsDesc.map((m) => r.values[m.ym] ?? 0),
      ]),
    };
  }, [hasUses, c18Rows, monthsDesc]);

  // ── C19 카테고리 - 월별 사용수 ───────────────────────────────────
  const c19Rows = useMemo<SimpleHeatRow[]>(() => {
    if (!hasUses || monthsDesc.length === 0) return [];

    const byCat = new Map<string, Record<string, number>>();
    const orderedCodes: string[] = [];
    for (const opt of base.categoryOptions) {
      orderedCodes.push(opt.code);
      byCat.set(opt.code, {});
    }

    for (const row of filtered.useRows) {
      for (const code of row.categories) {
        let bucket = byCat.get(code);
        if (!bucket) {
          bucket = {};
          byCat.set(code, bucket);
          orderedCodes.push(code);
        }
        bucket[row.month] = (bucket[row.month] ?? 0) + 1;
      }
    }

    return orderedCodes.map((code) => {
      const values = byCat.get(code) ?? {};
      const total = Object.values(values).reduce((sum, v) => sum + v, 0);
      return {
        key: code,
        label: base.categoryNameMap.get(code) ?? code,
        values,
        total,
      };
    });
  }, [
    hasUses,
    monthsDesc.length,
    base.categoryOptions,
    base.categoryNameMap,
    filtered.useRows,
  ]);

  const c19FixedColumns = useMemo<HeatFixedColumn<SimpleHeatRow>[]>(
    () => [
      {
        key: 'label',
        title: '카테고리',
        width: 112,
        fixed: true,
        sorter: (a, b) => a.label.localeCompare(b.label, 'ko'),
        render: (r) => r.label,
      },
    ],
    []
  );

  const c19Excel = useMemo<StatCardExcel>(() => {
    const header = ['카테고리', ...monthsDesc.map((m) => m.ym)];
    if (!hasUses || c19Rows.length === 0 || monthsDesc.length === 0) {
      return { sheet: '카테고리 - 월별 사용수', header, rows: [] };
    }
    return {
      sheet: '카테고리 - 월별 사용수',
      header,
      rows: c19Rows.map((r) => [
        r.label,
        ...monthsDesc.map((m) => r.values[m.ym] ?? 0),
      ]),
    };
  }, [hasUses, c19Rows, monthsDesc]);

  return (
    <div className="sta-section-body">
      {/* C16 한 줄 */}
      <Row gutter={[12, 12]}>
        <Col span={24}>
          <StatCard
            title="제휴처 - 월별 사용수"
            sub="최근 월이 왼쪽 · 색이 진할수록 많음"
            excel={c16Excel}
            empty={!hasUses || c16Rows.length === 0 || monthsDesc.length === 0}
          >
            <HeatTable<C16Row>
              fixedColumns={c16FixedColumns}
              valueColumns={monthColumns}
              rows={c16Rows}
              pageSize={PIVOT_PAGE_SIZE}
            />
          </StatCard>
        </Col>
      </Row>

      {/* C17 한 줄 */}
      <Row gutter={[12, 12]}>
        <Col span={24}>
          <StatCard
            title="제휴처 - 일자별 사용수"
            sub={`선택 기간의 마지막 ${c17Days}일 · 최근 날짜가 왼쪽`}
            extra={
              <Segmented<DayWindow>
                size="small"
                aria-label="일자별 사용수 기간 전환"
                value={c17Days}
                onChange={setC17Days}
                options={[
                  { label: '7일', value: 7 },
                  { label: '14일', value: 14 },
                  { label: '31일', value: 31 },
                ]}
              />
            }
            excel={c17Excel}
            empty={!hasUses || c17Rows.length === 0 || c17DayList.length === 0}
          >
            <HeatTable<C17Row>
              fixedColumns={c17FixedColumns}
              valueColumns={c17Columns}
              rows={c17Rows}
              pageSize={PIVOT_PAGE_SIZE}
              valueColWidth={c17Days === 31 ? 60 : 66}
              resetPageKey={`${c17Days}:${c17EndDate ?? ''}`}
              className="sta-heat-table--dense"
            />
          </StatCard>
        </Col>
      </Row>

      {/* C18 · C19 2열 */}
      <Row gutter={[12, 12]}>
        <Col xs={24} lg={12}>
          <StatCard
            title="공영/민영 - 월별 사용수"
            excel={c18Excel}
            empty={!hasUses || c18Rows.length === 0 || monthsDesc.length === 0}
          >
            <HeatTable<SimpleHeatRow>
              fixedColumns={c18FixedColumns}
              valueColumns={monthColumns}
              rows={c18Rows}
            />
          </StatCard>
        </Col>
        <Col xs={24} lg={12}>
          <StatCard
            title="카테고리 - 월별 사용수"
            excel={c19Excel}
            empty={!hasUses || c19Rows.length === 0 || monthsDesc.length === 0}
          >
            <HeatTable<SimpleHeatRow>
              fixedColumns={c19FixedColumns}
              valueColumns={monthColumns}
              rows={c19Rows}
            />
          </StatCard>
        </Col>
      </Row>
    </div>
  );
}
