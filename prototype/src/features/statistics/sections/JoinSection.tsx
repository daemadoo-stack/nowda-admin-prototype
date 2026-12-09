import { Col, Row, Table, type TableColumnsType } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import {
  AGE_GROUP_ORDER,
  countBy,
  dayList,
  GENDER_ORDER,
  monthList,
} from '../../../data/queries/statistics/metrics';
import type {
  DateSpan,
  FilteredStatResult,
  StatBase,
  StatFilter,
} from '../../../data/queries/statistics/types';
import { formatStatNation } from '../../../lib/nations';
import { BarList, type BarListItem } from '../charts/BarList';
import { ColumnChart, type ColumnChartItem } from '../charts/ColumnChart';
import { DonutChart, type DonutChartItem } from '../charts/DonutChart';
import { LineChart, type LineChartItem } from '../charts/LineChart';
import { GENDER_COLORS, STAT_JOIN_PRIMARY } from '../charts/palette';
import { StatCard } from '../StatCard';
import { fmtRate, fmtStatNumber, type StatCardExcel } from '../statFormat';

export type JoinSectionProps = {
  base: StatBase;
  filter: StatFilter;
  filtered: FilteredStatResult;
};

type C30Row = {
  date: string;
  joins: number;
  uses: number;
};

type C31Row = {
  code: string;
  nationLabel: string;
  joins: number;
  share: number;
};

const C30_PAGE_SIZE = 15;
const C31_PAGE_SIZE = 10;

const TRAILING_REGIONS = ['해외', '탈퇴회원', '미상'] as const;
const TRAILING_REGION_SET = new Set<string>(TRAILING_REGIONS);
const MUTED_AGE_SET = new Set<string>(['탈퇴회원', '미상']);

/**
 * STA-01 섹션 ⑦ 나우다 가입 — 카드 C25~C31 (기획서 6.22.2절 섹션 ⑦, T48)
 * - 가입 집계(S-07): 기간·연도·연월·내/외국인만 적용 (탈퇴 회원 포함)
 * - C30의 사용수 열만 사용 집계(모든 필터 적용)
 * - 배치: C25·C26 2열 / C27·C28·C29 3열 / C30·C31 2열
 */
export function JoinSection({ base, filter, filtered }: JoinSectionProps) {
  const [c30Page, setC30Page] = useState(1);
  const [c31Page, setC31Page] = useState(1);

  const joinTotal = filtered.joinRows.length;
  const useTotal = filtered.useRows.length;
  const hasJoins = joinTotal > 0;
  const hasUses = useTotal > 0;

  // 가입 필터(기간·연도·연월·내/외국인)가 바뀔 때만 C30·C31 페이지를 1로 되돌린다.
  // 제휴처·공영/민영 등 사용 전용 필터를 바꿀 때는 현재 페이지를 유지해 비교하기 쉽게 한다.
  const joinFilterKey = `${filter.from ?? ''}|${filter.to ?? ''}|${filter.years.join(',')}|${filter.months.join(',')}|${filter.fgs.join(',')}`;
  useEffect(() => {
    setC30Page(1);
    setC31Page(1);
  }, [joinFilterKey]);

  // 월별 가입 건수 (C25)
  const joinMonthsAsc = useMemo(
    () => monthList(filter, base.joinRange, base.today),
    [filter, base.joinRange, base.today]
  );

  const joinByMonth = useMemo(
    () => countBy(filtered.joinRows, (r) => r.month),
    [filtered.joinRows]
  );

  // 일자별 가입 · 사용 건수 (C26 · C30)
  const joinByDay = useMemo(
    () => countBy(filtered.joinRows, (r) => r.date),
    [filtered.joinRows]
  );

  const useByDay = useMemo(
    () => countBy(filtered.useRows, (r) => r.date),
    [filtered.useRows]
  );

  // ── C25 기간별 가입자 수 (ColumnChart, 초록 계열) ─────────────────
  const c25Data = useMemo<ColumnChartItem[]>(() => {
    if (!hasJoins) return [];
    return joinMonthsAsc.map((m) => ({
      key: m.ym,
      label: m.ym,
      tooltipLabel: m.label,
      value: joinByMonth.get(m.ym) ?? 0,
    }));
  }, [hasJoins, joinMonthsAsc, joinByMonth]);

  const c25Total = useMemo(
    () => c25Data.reduce((acc, d) => acc + d.value, 0),
    [c25Data]
  );

  const c25Excel = useMemo<StatCardExcel>(
    () => ({
      sheet: '기간별 가입자 수',
      header: ['연월', '가입자수'],
      rows: c25Data.map((d) => [d.key, d.value]),
    }),
    [c25Data]
  );

  // ── C26 일자별 가입 추이 (LineChart, 기간 안 모든 날짜 0 포함) ─────
  const c26Data = useMemo<LineChartItem[]>(() => {
    if (!hasJoins) return [];
    const days = dayList(filter, base.joinRange);
    return days.map((date) => ({
      date,
      value: joinByDay.get(date) ?? 0,
    }));
  }, [hasJoins, filter, base.joinRange, joinByDay]);

  const c26Total = useMemo(
    () => c26Data.reduce((acc, d) => acc + d.value, 0),
    [c26Data]
  );

  const c26Excel = useMemo<StatCardExcel>(
    () => ({
      sheet: '일자별 가입 추이',
      header: ['일자', '가입자수'],
      rows: c26Data.map((d) => [d.date, d.value]),
    }),
    [c26Data]
  );

  // ── C27 가입자 성별 (DonutChart, S-09: 여성·남성·탈퇴회원) ────────
  const c27Data = useMemo<DonutChartItem[]>(() => {
    if (!hasJoins) return [];
    const genderCounts = countBy(filtered.joinRows, (r) => r.gender);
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
  }, [hasJoins, filtered.joinRows]);

  const c27Total = useMemo(
    () => c27Data.reduce((acc, d) => acc + d.value, 0),
    [c27Data]
  );

  const c27Excel = useMemo<StatCardExcel>(
    () => ({
      sheet: '가입자 성별',
      header: ['성별', '가입자수'],
      rows: c27Data.map((d) => [d.label, d.value]),
    }),
    [c27Data]
  );

  // ── C28 가입자 연령대 (BarList, S-10 순서, 탈퇴회원·미상 회색 맨 뒤) ──
  const c28Data = useMemo<BarListItem[]>(() => {
    if (!hasJoins) return [];
    const ageCounts = countBy(filtered.joinRows, (r) => r.ageGroup);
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
  }, [hasJoins, filtered.joinRows]);

  const c28Total = useMemo(
    () => c28Data.reduce((acc, d) => acc + d.value, 0),
    [c28Data]
  );

  const c28Excel = useMemo<StatCardExcel>(
    () => ({
      sheet: '가입자 연령대',
      header: ['연령대', '가입자수'],
      rows: c28Data.map((d) => [d.label, d.value]),
    }),
    [c28Data]
  );

  // ── C29 지역별 가입자 수 (BarList, S-11 많은 순, 해외·탈퇴회원·미상 회색 맨 뒤) ──
  const c29Data = useMemo<BarListItem[]>(() => {
    if (!hasJoins) return [];
    const regionCounts = countBy(filtered.joinRows, (r) => r.region);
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
  }, [hasJoins, filtered.joinRows]);

  const c29Total = useMemo(
    () => c29Data.reduce((acc, d) => acc + d.value, 0),
    [c29Data]
  );

  const c29Excel = useMemo<StatCardExcel>(
    () => ({
      sheet: '지역별 가입자 수',
      header: ['지역', '가입자수'],
      rows: c29Data.map((d) => [d.label, d.value]),
    }),
    [c29Data]
  );

  // ── C30 일자별 가입·사용 (표, 일자 내림차순, 15행씩, 합계 행 '총 합계') ──
  const combinedRange = useMemo<DateSpan | null>(() => {
    if (base.joinRange && base.useRange) {
      return {
        min:
          base.joinRange.min < base.useRange.min
            ? base.joinRange.min
            : base.useRange.min,
        max:
          base.joinRange.max > base.useRange.max
            ? base.joinRange.max
            : base.useRange.max,
      };
    }
    return base.joinRange ?? base.useRange;
  }, [base.joinRange, base.useRange]);

  const c30Rows = useMemo<C30Row[]>(() => {
    if (!hasJoins && !hasUses) return [];
    const daysDesc = dayList(filter, combinedRange).reverse();
    return daysDesc.map((date) => ({
      date,
      joins: joinByDay.get(date) ?? 0,
      uses: useByDay.get(date) ?? 0,
    }));
  }, [hasJoins, hasUses, filter, combinedRange, joinByDay, useByDay]);

  const c30Columns = useMemo<TableColumnsType<C30Row>>(
    () => [
      {
        title: '일자',
        dataIndex: 'date',
        key: 'date',
        sorter: (a, b) => a.date.localeCompare(b.date),
      },
      {
        title: '가입자수',
        dataIndex: 'joins',
        key: 'joins',
        align: 'right',
        sorter: (a, b) => a.joins - b.joins,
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
    ],
    []
  );

  const c30Excel = useMemo<StatCardExcel>(() => {
    const header = ['일자', '가입자수', '사용수'];
    if (c30Rows.length === 0) {
      return { sheet: '일자별 가입·사용', header, rows: [] };
    }
    return {
      sheet: '일자별 가입·사용',
      header,
      rows: [
        ...c30Rows.map((r) => [r.date, r.joins, r.uses]),
        ['총 합계', joinTotal, useTotal],
      ],
    };
  }, [c30Rows, joinTotal, useTotal]);

  const c30MaxPage = Math.max(1, Math.ceil(c30Rows.length / C30_PAGE_SIZE));
  const safeC30Page = Math.min(c30Page, c30MaxPage);

  // ── C31 가입자 국적 (표, 가입자수 순, 10행씩, 소수 2자리 %) ────────
  const c31Rows = useMemo<C31Row[]>(() => {
    if (!hasJoins) return [];
    const nationCounts = countBy(filtered.joinRows, (r) => r.nationCode);
    const list: C31Row[] = [];
    for (const [code, joins] of nationCounts) {
      if (joins <= 0) continue;
      list.push({
        code,
        nationLabel: formatStatNation(code),
        joins,
        share: joinTotal > 0 ? joins / joinTotal : 0,
      });
    }
    list.sort((a, b) => {
      if (b.joins !== a.joins) return b.joins - a.joins;
      const aSpecial = a.code === '탈퇴회원' || a.code === '미상' ? 1 : 0;
      const bSpecial = b.code === '탈퇴회원' || b.code === '미상' ? 1 : 0;
      if (aSpecial !== bSpecial) return aSpecial - bSpecial;
      return a.nationLabel.localeCompare(b.nationLabel, 'ko');
    });
    return list;
  }, [hasJoins, filtered.joinRows, joinTotal]);

  const c31Columns = useMemo<TableColumnsType<C31Row>>(
    () => [
      {
        title: '국적',
        dataIndex: 'nationLabel',
        key: 'nationLabel',
        sorter: (a, b) => a.nationLabel.localeCompare(b.nationLabel, 'ko'),
      },
      {
        title: '가입자수',
        dataIndex: 'joins',
        key: 'joins',
        align: 'right',
        sorter: (a, b) => a.joins - b.joins,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '비중',
        key: 'share',
        align: 'right',
        sorter: (a, b) => a.share - b.share,
        render: (_: unknown, r: C31Row) => fmtRate(r.joins, joinTotal, 2),
      },
    ],
    [joinTotal]
  );

  const c31Excel = useMemo<StatCardExcel>(() => {
    const header = ['국적', '가입자수'];
    if (!hasJoins || c31Rows.length === 0) {
      return { sheet: '가입자 국적', header, rows: [] };
    }
    return {
      sheet: '가입자 국적',
      header,
      rows: c31Rows.map((r) => [r.nationLabel, r.joins]),
    };
  }, [hasJoins, c31Rows]);

  const c31MaxPage = Math.max(1, Math.ceil(c31Rows.length / C31_PAGE_SIZE));
  const safeC31Page = Math.min(c31Page, c31MaxPage);

  return (
    <div className="sta-section-body">
      {/* C25 · C26 2열 */}
      <Row gutter={[12, 12]}>
        <Col xs={24} lg={12}>
          <StatCard
            title="기간별 가입자 수"
            sub="월별 가입 · 기간·내외국인 조건만 적용"
            excel={c25Excel}
            empty={!hasJoins || c25Total === 0}
          >
            <ColumnChart data={c25Data} color={STAT_JOIN_PRIMARY} unit="명" />
          </StatCard>
        </Col>
        <Col xs={24} lg={12}>
          <StatCard
            title="일자별 가입 추이"
            excel={c26Excel}
            empty={!hasJoins || c26Total === 0}
          >
            <LineChart data={c26Data} color={STAT_JOIN_PRIMARY} unit="명" />
          </StatCard>
        </Col>
      </Row>

      {/* C27 · C28 · C29 3열 */}
      <Row gutter={[12, 12]}>
        <Col xs={24} lg={8}>
          <StatCard
            title="가입자 성별"
            excel={c27Excel}
            empty={!hasJoins || c27Total === 0}
          >
            <DonutChart data={c27Data} unit="명" />
          </StatCard>
        </Col>
        <Col xs={24} lg={8}>
          <StatCard
            title="가입자 연령대"
            excel={c28Excel}
            empty={!hasJoins || c28Total === 0}
          >
            <BarList data={c28Data} color={STAT_JOIN_PRIMARY} unit="명" />
          </StatCard>
        </Col>
        <Col xs={24} lg={8}>
          <StatCard
            title="지역별 가입자 수"
            excel={c29Excel}
            empty={!hasJoins || c29Total === 0}
          >
            <BarList
              data={c29Data}
              color={STAT_JOIN_PRIMARY}
              unit="명"
              maxHeight={296}
            />
          </StatCard>
        </Col>
      </Row>

      {/* C30 · C31 2열 */}
      <Row gutter={[12, 12]}>
        <Col xs={24} lg={12}>
          <StatCard
            title="일자별 가입·사용"
            excel={c30Excel}
            empty={c30Rows.length === 0}
          >
            <Table<C30Row>
              size="small"
              bordered
              className="sta-table"
              rowKey="date"
              columns={c30Columns}
              dataSource={c30Rows}
              pagination={{
                current: safeC30Page,
                pageSize: C30_PAGE_SIZE,
                showSizeChanger: false,
                size: 'small',
                hideOnSinglePage: true,
                onChange: (next) => setC30Page(next),
              }}
              scroll={{ x: 'max-content' }}
              summary={() => (
                <Table.Summary fixed>
                  <Table.Summary.Row>
                    <Table.Summary.Cell index={0}>총 합계</Table.Summary.Cell>
                    <Table.Summary.Cell index={1} align="right">
                      {fmtStatNumber(joinTotal)}
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={2} align="right">
                      {fmtStatNumber(useTotal)}
                    </Table.Summary.Cell>
                  </Table.Summary.Row>
                </Table.Summary>
              )}
            />
          </StatCard>
        </Col>
        <Col xs={24} lg={12}>
          <StatCard
            title="가입자 국적"
            sub="국적 코드 기준"
            excel={c31Excel}
            empty={!hasJoins || c31Rows.length === 0}
          >
            <Table<C31Row>
              size="small"
              bordered
              className="sta-table"
              rowKey="code"
              columns={c31Columns}
              dataSource={c31Rows}
              pagination={{
                current: safeC31Page,
                pageSize: C31_PAGE_SIZE,
                showSizeChanger: false,
                size: 'small',
                hideOnSinglePage: true,
                onChange: (next) => setC31Page(next),
              }}
              scroll={{ x: 'max-content' }}
            />
          </StatCard>
        </Col>
      </Row>
    </div>
  );
}
