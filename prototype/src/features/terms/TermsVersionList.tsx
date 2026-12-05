import { Button, Checkbox, Select } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useId, useMemo, useState } from 'react';
import { usePerm } from '../../app/permission';
import { DataTable } from '../../components/DataTable';
import {
  termsEndDay,
  termsRegisteredLangs,
  termsStatus,
  todayYmd,
  type TermsTypeRow,
} from '../../data/selectors';
import type { NwdTermsVersion, TermsStatus } from '../../data/types';
import { fmtDateTime, fmtNumber, ymdToDate } from '../../lib/format';
import { TermsCompareModal, type TermsCompareRight } from './TermsCompareModal';
import { TermsStatusTag } from './TermsTypeTable';

export type TermsStatusFilter = 'all' | TermsStatus;

const STATUS_FILTER_OPTIONS: Array<{ value: TermsStatusFilter; label: string }> = [
  { value: 'all', label: '전체' },
  { value: 'draft', label: '작성 중' },
  { value: 'scheduled', label: '시행 예정' },
  { value: 'active', label: '시행 중' },
  { value: 'ended', label: '종료' },
  { value: 'deleted', label: '삭제됨' },
];

type VersionListRow = NwdTermsVersion & {
  status: TermsStatus;
  endDay: string | null;
};

/** 일시를 날짜 줄과 시각 줄로만 나눠 보여 준다(날짜 중간에서 끊기지 않게). */
function renderDateTime(val: string | null | undefined) {
  const text = fmtDateTime(val);
  if (text === '-') return text;
  const [day, time] = text.split(' ');
  return (
    <>
      <span className="terms-nowrap">{day}</span>{' '}
      <span className="terms-nowrap">{time}</span>
    </>
  );
}

export type TermsVersionListProps = {
  selectedRow: TermsTypeRow | null;
  statusFilter: TermsStatusFilter;
  onStatusFilterChange: (next: TermsStatusFilter) => void;
  onSelectVersion: (tmvid: string) => void;
  onCreateVersion: (termsType: string) => void;
};

/**
 * TRM-01 오른쪽 '{종류명} 버전' 목록 (기획서 6.17절, trm.html TRM-01 #4~#18)
 */
export function TermsVersionList({
  selectedRow,
  statusFilter,
  onStatusFilterChange,
  onSelectVersion,
  onCreateVersion,
}: TermsVersionListProps) {
  const perm = usePerm();
  const statusSelectId = useId();

  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [compareState, setCompareState] = useState<{
    open: boolean;
    leftId: string | null;
    right: TermsCompareRight | null;
  }>({ open: false, leftId: null, right: null });

  const today = todayYmd();

  // 약관 종류가 바뀌면 체크를 비운다 (T16 4절)
  const selectedCode = selectedRow?.code ?? null;
  useEffect(() => {
    setCheckedIds([]);
  }, [selectedCode]);

  const enrichedRows = useMemo<VersionListRow[]>(() => {
    if (!selectedRow) return [];
    const sameType = selectedRow.versions;
    return sameType
      .map((v) => ({
        ...v,
        status: termsStatus(v, sameType, today),
        endDay: termsEndDay(v, sameType, today),
      }))
      .sort((a, b) => b.VERSION_NO - a.VERSION_NO);
  }, [selectedRow, today]);

  const filteredRows = useMemo<VersionListRow[]>(() => {
    if (statusFilter === 'all') {
      return enrichedRows.filter((r) => r.status !== 'deleted');
    }
    return enrichedRows.filter((r) => r.status === statusFilter);
  }, [enrichedRows, statusFilter]);

  // 현재 표시되는 목록에서 빠진 체크 항목은 정리
  useEffect(() => {
    const visibleSet = new Set(filteredRows.map((r) => r.TMVID));
    setCheckedIds((prev) => {
      const next = prev.filter((id) => visibleSet.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [filteredRows]);

  const handleToggleCheck = (tmvid: string, checked: boolean) => {
    setCheckedIds((prev) => {
      if (checked) {
        if (prev.includes(tmvid) || prev.length >= 2) return prev;
        return [...prev, tmvid];
      }
      return prev.filter((id) => id !== tmvid);
    });
  };

  const canCompare = checkedIds.length === 2;

  const handleOpenCompare = () => {
    if (!selectedRow || checkedIds.length !== 2) return;
    const picked = checkedIds
      .map((id) => selectedRow.versions.find((v) => v.TMVID === id))
      .filter((v): v is NwdTermsVersion => Boolean(v));
    if (picked.length !== 2) return;
    picked.sort((a, b) => a.VERSION_NO - b.VERSION_NO);
    setCompareState({
      open: true,
      leftId: picked[0].TMVID,
      right: { id: picked[1].TMVID },
    });
  };

  const createDisabledReason = useMemo<string | null>(() => {
    if (!selectedRow) return '약관 종류를 선택하세요.';
    if (!selectedRow.active) return '사용하지 않는 약관 종류입니다.';
    if (selectedRow.pendingVersion) {
      return `작성 중이거나 시행 예정인 버전(v${selectedRow.pendingVersion.VERSION_NO})이 있습니다. 그 버전을 고치세요.`;
    }
    return null;
  }, [selectedRow]);

  const columns: ColumnsType<VersionListRow> = useMemo(
    () => [
      {
        title: '선택',
        key: 'select',
        width: 40,
        align: 'center',
        onCell: () => ({
          onClick: (e) => {
            e.stopPropagation();
          },
        }),
        render: (_val, record) => {
          const isChecked = checkedIds.includes(record.TMVID);
          const isDisabled = !isChecked && checkedIds.length >= 2;
          return (
            <Checkbox
              checked={isChecked}
              disabled={isDisabled}
              aria-label={`v${record.VERSION_NO} 비교 선택`}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => handleToggleCheck(record.TMVID, e.target.checked)}
            />
          );
        },
      },
      {
        title: '버전',
        dataIndex: 'VERSION_NO',
        key: 'VERSION_NO',
        width: 42,
        align: 'center',
        render: (val: number) => `v${val}`,
      },
      {
        title: '상태',
        dataIndex: 'status',
        key: 'status',
        width: 76,
        align: 'center',
        render: (st: TermsStatus) => <TermsStatusTag status={st} />,
      },
      {
        title: '시행일',
        dataIndex: 'EFFECT_DAY',
        key: 'EFFECT_DAY',
        width: 88,
        align: 'center',
        className: 'terms-date-col',
        render: (val: string, record) => {
          const formatted = ymdToDate(val);
          if (record.status === 'draft' && val < today) {
            return (
              <span className="terms-effect-late">
                <span className="terms-nowrap">{formatted}</span>
                <span className="terms-nowrap"> (지남)</span>
              </span>
            );
          }
          return formatted;
        },
      },
      {
        title: '종료일',
        dataIndex: 'endDay',
        key: 'endDay',
        width: 88,
        align: 'center',
        className: 'terms-date-col',
        render: (val: string | null) => (val ? ymdToDate(val) : '-'),
      },
      {
        title: '제목',
        dataIndex: 'TITLE_KR',
        key: 'TITLE_KR',
        width: 140,
        align: 'left',
        ellipsis: true,
      },
      {
        title: '개정 요약',
        dataIndex: 'CHANGE_SUMMARY',
        key: 'CHANGE_SUMMARY',
        align: 'left',
        ellipsis: { showTitle: false },
        render: (val: string | null) => {
          const trimmed = val?.trim();
          if (!trimmed) return '-';
          return (
            <span className="terms-summary-ellipsis" title={trimmed}>
              {trimmed}
            </span>
          );
        },
      },
      {
        title: '등록 언어',
        key: 'registeredLangs',
        width: 130,
        align: 'left',
        className: 'terms-langs-col',
        render: (_val, record) => termsRegisteredLangs(record),
      },
      {
        title: '확정일시',
        dataIndex: 'CONFIRMED_AT',
        key: 'CONFIRMED_AT',
        width: 88,
        align: 'center',
        className: 'terms-date-col terms-datetime-col',
        render: (val: string | null) => renderDateTime(val),
      },
      {
        title: '수정일시',
        dataIndex: 'CHANGED',
        key: 'CHANGED',
        width: 88,
        align: 'center',
        className: 'terms-date-col terms-datetime-col',
        render: (val: string) => renderDateTime(val),
      },
    ],
    [checkedIds, today]
  );

  return (
    <section className="terms-pane terms-pane-right" aria-label="약관 버전 목록">
      <div className="terms-right-head">
        <div className="terms-pane-title">
          {selectedRow ? `${selectedRow.name} 버전` : '약관 버전'}
        </div>

        <div className="terms-filter-inline">
          <label htmlFor={statusSelectId} className="search-item-label">
            상태
          </label>
          <Select<TermsStatusFilter>
            id={statusSelectId}
            value={statusFilter}
            options={STATUS_FILTER_OPTIONS}
            onChange={onStatusFilterChange}
            style={{ width: 120 }}
          />
        </div>
      </div>

      <div className="terms-list-toolbar">
        <div className="data-table-total" style={{ marginBottom: 0 }}>
          총 <strong>{fmtNumber(filteredRows.length)}</strong>건
        </div>

        <div className="terms-list-actions">
          <Button disabled={!canCompare} onClick={handleOpenCompare}>
            버전 비교
          </Button>
          {!canCompare && (
            <span className="terms-action-hint">비교할 버전 2개를 체크하세요.</span>
          )}

          {perm.update && (
            <Button
              type="primary"
              disabled={Boolean(createDisabledReason)}
              onClick={() => {
                if (selectedRow && !createDisabledReason) {
                  onCreateVersion(selectedRow.code);
                }
              }}
            >
              새 버전 만들기
            </Button>
          )}
        </div>
      </div>

      {perm.update && createDisabledReason && (
        <div className="terms-create-disabled-hint">{createDisabledReason}</div>
      )}

      <DataTable<VersionListRow>
        rowKey="TMVID"
        columns={columns}
        rows={filteredRows}
        numbered={false}
        showTotal={false}
        scrollX={850}
        onRowClick={(record) => onSelectVersion(record.TMVID)}
      />

      <TermsCompareModal
        open={compareState.open}
        onClose={() => setCompareState((prev) => ({ ...prev, open: false }))}
        versions={selectedRow?.versions ?? []}
        leftId={compareState.leftId}
        right={compareState.right}
      />
    </section>
  );
}
