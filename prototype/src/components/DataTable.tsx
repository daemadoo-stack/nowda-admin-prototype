import { Pagination, Select, Table } from 'antd';
import type { ColumnsType, ColumnType, TableProps } from 'antd/es/table';
import type { SorterResult } from 'antd/es/table/interface';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { fmtNumber } from '../lib/format';

export type DataTableSort = {
  columnKey: string;
  order: 'ascend' | 'descend';
};

export type DataTableProps<T extends object> = {
  columns: ColumnsType<T>;
  rows: T[];
  rowKey: string | ((record: T) => string);
  onRowClick?: (record: T) => void;
  numbered?: boolean;
  defaultSort?: DataTableSort;
  showTotal?: boolean;
  totalHint?: ReactNode;
  scrollX?: number | string | true;
  rowSelection?: TableProps<T>['rowSelection'];
  rowClassName?: (record: T, index: number) => string;
  onSortChange?: (sort: DataTableSort | null) => void;
  defaultPageSize?: number;
};

const PAGE_SIZE_OPTIONS = [10, 20, 30, 40, 50, 100].map((n) => ({
  value: n,
  label: String(n),
}));

function getRowKeyString<T extends object>(
  record: T,
  rowKey: string | ((record: T) => string)
): string {
  if (typeof rowKey === 'function') return rowKey(record);
  const val = (record as Record<string, unknown>)[rowKey];
  return val == null ? '' : String(val);
}

function getColumnKey<T>(col: ColumnsType<T>[number]): string {
  if (col.key != null) return String(col.key);
  if ('dataIndex' in col && col.dataIndex != null) {
    return Array.isArray(col.dataIndex)
      ? col.dataIndex.join('.')
      : String(col.dataIndex);
  }
  return '';
}

function findColumnByKey<T>(
  columns: ColumnsType<T>,
  columnKey: string
): ColumnType<T> | undefined {
  for (const col of columns) {
    if ('children' in col && Array.isArray(col.children)) {
      const found = findColumnByKey(col.children, columnKey);
      if (found) return found;
    } else if (getColumnKey(col) === columnKey) {
      return col as ColumnType<T>;
    }
  }
  return undefined;
}

function extractCompareFn<T>(
  sorter: ColumnType<T>['sorter']
): ((a: T, b: T) => number) | null {
  if (typeof sorter === 'function') {
    return sorter as (a: T, b: T) => number;
  }
  if (sorter && typeof sorter === 'object' && typeof sorter.compare === 'function') {
    return sorter.compare as (a: T, b: T) => number;
  }
  return null;
}

/**
 * columns에 정의된 sorter로 전체 행을 정렬하는 순수 함수.
 * DataTable과 ExcelButton이 동일한 정렬 순서를 공유할 때 사용한다.
 */
export function sortRowsBy<T>(
  rows: T[],
  columns: ColumnsType<T>,
  sort: DataTableSort | null
): T[] {
  if (!sort) return rows;
  const targetCol = findColumnByKey(columns, sort.columnKey);
  if (!targetCol || !targetCol.sorter) {
    return rows;
  }
  const compare = extractCompareFn(targetCol.sorter);
  if (!compare) return rows;
  const copy = [...rows];
  copy.sort((a, b) => {
    const diff = compare(a, b);
    return sort.order === 'ascend' ? diff : -diff;
  });
  return copy;
}

/**
 * 공통 목록 표 (기획서 4.5절 CR-08, 4.6절, A-07)
 * - 표 위 왼쪽 '총 n건' (showTotal 기본 true)
 * - numbered면 첫 열 '번호' = 전체 건수 - 앞 행 수
 * - 표 아래 왼쪽 '목록개수' Select(10·20·30·40·50·100, 기본 10), 오른쪽 페이지 이동
 * - 빈 목록 문구 "표시할 데이터가 없습니다."
 * - 정렬은 전체 rows 기준으로 적용 후 페이지 분할, 정렬 변경 및 검색 결과 변경 시 1페이지로 이동
 */
export function DataTable<T extends object>({
  columns,
  rows,
  rowKey,
  onRowClick,
  numbered = false,
  defaultSort,
  showTotal = true,
  totalHint,
  scrollX = 'max-content',
  rowSelection,
  rowClassName,
  onSortChange,
  defaultPageSize = 10,
}: DataTableProps<T>) {
  const sizeSelectId = useId();
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(defaultPageSize);
  const [sortState, setSortState] = useState<DataTableSort | null>(defaultSort ?? null);

  // 검색 조건 변경 등으로 행 집합(키 목록)이 바뀌면 1페이지로 이동
  // (같은 행 집합에서 모달 열기 등 단순 리렌더 시에는 현재 페이지 유지)
  const prevRowKeysRef = useRef<string[] | null>(null);
  useEffect(() => {
    const nextKeys = rows.map((r) => getRowKeyString(r, rowKey));
    const prevKeys = prevRowKeysRef.current;
    if (prevKeys !== null) {
      let changed = prevKeys.length !== nextKeys.length;
      if (!changed) {
        for (let i = 0; i < nextKeys.length; i++) {
          if (prevKeys[i] !== nextKeys[i]) {
            changed = true;
            break;
          }
        }
      }
      if (changed) {
        setPage(1);
      }
    }
    prevRowKeysRef.current = nextKeys;
  }, [rows, rowKey]);

  const sortedRows = useMemo(
    () => sortRowsBy(rows, columns, sortState),
    [rows, columns, sortState]
  );

  const totalCount = sortedRows.length;
  const maxPage = Math.max(1, Math.ceil(totalCount / pageSize));
  const currentPage = Math.min(page, maxPage);

  const pagedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedRows.slice(start, start + pageSize);
  }, [sortedRows, currentPage, pageSize]);

  const tableColumns: ColumnsType<T> = useMemo(() => {
    const mapped: ColumnsType<T> = columns.map((col) => {
      if (!('sorter' in col) || !col.sorter) {
        return col;
      }
      const colKey = getColumnKey(col);
      return {
        ...col,
        key: col.key ?? colKey,
        // 정렬은 DataTable에서 전체 행 대상으로 처리하고 AntD Table은 헤더 표시·클릭 이벤트만 담당
        sorter: true,
        sortDirections: col.sortDirections ?? ['descend', 'ascend'],
        sortOrder: sortState && sortState.columnKey === colKey ? sortState.order : null,
        showSorterTooltip: col.showSorterTooltip ?? false,
      };
    });

    if (!numbered) {
      return mapped;
    }

    const numberColumn: ColumnType<T> = {
      title: '번호',
      key: '__rowNumber',
      width: 72,
      align: 'center',
      render: (_val, _record, index) =>
        fmtNumber(totalCount - ((currentPage - 1) * pageSize + index)),
    };
    return [numberColumn, ...mapped];
  }, [columns, numbered, totalCount, currentPage, pageSize, sortState]);

  const handleTableChange: TableProps<T>['onChange'] = (
    _pagination,
    _filters,
    sorter,
    extra
  ) => {
    if (extra.action !== 'sort') return;
    const single = (Array.isArray(sorter) ? sorter[0] : sorter) as SorterResult<T> | undefined;

    let nextSort: DataTableSort | null;
    if (single && (single.order === 'ascend' || single.order === 'descend')) {
      const clickedKey =
        single.columnKey != null
          ? String(single.columnKey)
          : single.column
            ? getColumnKey(single.column)
            : '';
      if (!clickedKey) return;
      nextSort = { columnKey: clickedKey, order: single.order };
    } else if (defaultSort) {
      // AntD가 정렬 해제(order=undefined, columnKey=undefined)를 넘길 때:
      // 기본 정렬 열이면 내림차순 ↔ 오름차순 전환 유지, 다른 열이면 기본 정렬로 복귀
      if (sortState && sortState.columnKey === defaultSort.columnKey) {
        nextSort = {
          columnKey: sortState.columnKey,
          order: sortState.order === 'descend' ? 'ascend' : 'descend',
        };
      } else {
        nextSort = defaultSort;
      }
    } else {
      nextSort = null;
    }

    setSortState(nextSort);
    setPage(1);
    onSortChange?.(nextSort);
  };

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize);
    setPage(1);
  };

  return (
    <div className="data-table-wrap">
      {showTotal && (
        <div className="data-table-total">
          총 <strong>{fmtNumber(totalCount)}</strong>건
          {totalHint && <span className="data-table-total-hint">{totalHint}</span>}
        </div>
      )}

      <Table<T>
        rowKey={rowKey}
        size="small"
        bordered
        columns={tableColumns}
        dataSource={pagedRows}
        pagination={false}
        scroll={{ x: scrollX }}
        rowSelection={rowSelection}
        locale={{
          emptyText: <div className="data-table-empty">표시할 데이터가 없습니다.</div>,
        }}
        onChange={handleTableChange}
        onRow={
          onRowClick
            ? (record) => ({
                onClick: (e) => {
                  const target = e.target as HTMLElement | null;
                  if (target?.closest('.ant-table-selection-column')) return;
                  onRowClick(record);
                },
              })
            : undefined
        }
        rowClassName={
          rowClassName || onRowClick
            ? (record, index) => {
                const classes: string[] = [];
                if (onRowClick) classes.push('data-table-row-clickable');
                if (rowClassName) {
                  const extra = rowClassName(record, index);
                  if (extra) classes.push(extra);
                }
                return classes.join(' ');
              }
            : undefined
        }
      />

      <div className="data-table-footer">
        <div className="data-table-size">
          <label htmlFor={sizeSelectId} className="data-table-size-label">
            목록개수
          </label>
          <Select<number>
            id={sizeSelectId}
            value={pageSize}
            options={PAGE_SIZE_OPTIONS}
            onChange={handlePageSizeChange}
            style={{ width: 82 }}
          />
        </div>
        <Pagination
          size="small"
          current={currentPage}
          pageSize={pageSize}
          total={totalCount}
          showSizeChanger={false}
          onChange={(nextPage) => setPage(nextPage)}
        />
      </div>
    </div>
  );
}
