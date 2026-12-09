import { Table, type TableColumnsType } from 'antd';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { fmtStatNumber } from '../statFormat';

/** 색 칸 표의 값 열(월 또는 일자) 정의 */
export type HeatColumn = {
  key: string;
  label: string;
  tooltip?: string;
  width?: number;
};

/** 색 칸 표의 앞쪽 고정 열 정의 */
export type HeatFixedColumn<T> = {
  key: string;
  title: string;
  width?: number;
  /** true이면 가로 스크롤 시 왼쪽 고정 (기본: 첫 번째 열만 고정) */
  fixed?: boolean;
  align?: 'left' | 'right' | 'center';
  sorter?: (a: T, b: T) => number;
  render: (row: T) => ReactNode;
};

/** 색 칸 표 행의 최소 형태 */
export type HeatTableRowBase = {
  key: string;
  values: Record<string, number>;
};

export type HeatTableProps<T extends HeatTableRowBase> = {
  fixedColumns: HeatFixedColumn<T>[];
  valueColumns: HeatColumn[];
  rows: T[];
  /** 페이지 크기. 0 또는 미지정이면 페이지 나누기 없음 */
  pageSize?: number;
  /** 값 열 기본 너비(px) */
  valueColWidth?: number;
  /** 값이 바뀌면 1페이지로 초기화 */
  resetPageKey?: string | number;
  /** 하단 합계 행 (필요 시) */
  summary?: (data: readonly T[]) => ReactNode;
  className?: string;
};

/**
 * 6.22.2 '색 칸 표' 규칙:
 * - 값 > 0: 기본 파란색(#2d8fd5 = rgb(45, 143, 213))의 투명도 0.08 + 0.85 × (값 ÷ 표의 최댓값)
 * - 투명도 0.5 이상이면 흰 글자, 미만이면 어두운 글자
 * - 0: 빈 칸에 회색 '0'
 */
function calcHeatAlpha(value: number, maxValue: number): number {
  if (value <= 0 || maxValue <= 0) return 0;
  return 0.08 + 0.85 * (value / maxValue);
}

/**
 * STA-01 색 칸 표(히트맵) 공용 부품 (기획서 6.22.2절 '색 칸 표', T46·T47 공용)
 * - 앞쪽 고정 열 + 월/일자 값 칸들 + 페이지 나누기
 * - 최댓값은 현재 페이지가 아닌 표 전체 행·열 기준으로 계산한다.
 */
export function HeatTable<T extends HeatTableRowBase>({
  fixedColumns,
  valueColumns,
  rows,
  pageSize,
  valueColWidth = 82,
  resetPageKey,
  summary,
  className,
}: HeatTableProps<T>) {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [resetPageKey, rows]);

  // 표 전체 값 칸의 최댓값 계산
  const maxValue = useMemo(() => {
    let max = 0;
    for (const row of rows) {
      for (const vc of valueColumns) {
        const val = row.values[vc.key] ?? 0;
        if (val > max) max = val;
      }
    }
    return max;
  }, [rows, valueColumns]);

  const columns = useMemo<TableColumnsType<T>>(() => {
    const leading: TableColumnsType<T> = fixedColumns.map((fc, idx) => ({
      title: fc.title,
      key: fc.key,
      width: fc.width,
      fixed: (fc.fixed ?? idx === 0) ? 'left' : undefined,
      align: fc.align ?? 'left',
      sorter: fc.sorter,
      render: (_: unknown, record: T) => fc.render(record),
    }));

    const trailing: TableColumnsType<T> = valueColumns.map((vc) => ({
      title: vc.tooltip ? <span title={vc.tooltip}>{vc.label}</span> : vc.label,
      key: `heat_${vc.key}`,
      width: vc.width ?? valueColWidth,
      align: 'right' as const,
      sorter: (a: T, b: T) => (a.values[vc.key] ?? 0) - (b.values[vc.key] ?? 0),
      onCell: (record: T) => {
        const val = record.values[vc.key] ?? 0;
        if (val > 0 && maxValue > 0) {
          const alpha = calcHeatAlpha(val, maxValue);
          return {
            className: 'sta-heat-cell sta-heat-cell--active',
            style: {
              backgroundColor: `rgba(45, 143, 213, ${alpha.toFixed(4)})`,
              color: alpha >= 0.5 ? '#ffffff' : '#111827',
            },
          };
        }
        return {
          className: 'sta-heat-cell sta-heat-cell--zero',
        };
      },
      render: (_: unknown, record: T) => {
        const val = record.values[vc.key] ?? 0;
        return val > 0 ? fmtStatNumber(val) : '0';
      },
    }));

    return [...leading, ...trailing];
  }, [fixedColumns, valueColumns, valueColWidth, maxValue]);

  const pagination = useMemo(() => {
    if (!pageSize || pageSize <= 0) return false as const;
    const maxPage = Math.max(1, Math.ceil(rows.length / pageSize));
    const safePage = Math.min(page, maxPage);
    return {
      current: safePage,
      pageSize,
      showSizeChanger: false,
      size: 'small' as const,
      hideOnSinglePage: true,
      onChange: (next: number) => setPage(next),
    };
  }, [pageSize, rows.length, page]);

  return (
    <Table<T>
      size="small"
      bordered
      className={`sta-table sta-heat-table${className ? ` ${className}` : ''}`}
      rowKey="key"
      columns={columns}
      dataSource={rows}
      pagination={pagination}
      scroll={{ x: 'max-content' }}
      summary={summary}
    />
  );
}
