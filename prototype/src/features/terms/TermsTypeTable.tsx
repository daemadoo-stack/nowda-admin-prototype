import { Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo } from 'react';
import { TERMS_STATUS_LABELS, type TermsTypeRow } from '../../data/selectors';
import type { TermsStatus } from '../../data/types';
import { ymdToDate } from '../../lib/format';

export function TermsStatusTag({ status }: { status: TermsStatus }) {
  if (status === 'active') {
    return (
      <Tag color="blue" style={{ marginInlineEnd: 0 }}>
        {TERMS_STATUS_LABELS[status]}
      </Tag>
    );
  }
  if (status === 'scheduled') {
    return (
      <Tag className="terms-tag-scheduled" style={{ marginInlineEnd: 0 }}>
        {TERMS_STATUS_LABELS[status]}
      </Tag>
    );
  }
  return (
    <Tag color="default" style={{ marginInlineEnd: 0 }}>
      {TERMS_STATUS_LABELS[status]}
    </Tag>
  );
}

export type TermsTypeTableProps = {
  rows: TermsTypeRow[];
  selectedType: string | null;
  onSelect: (code: string) => void;
};

/**
 * TRM-01 왼쪽 '약관 종류' 표 (기획서 6.17절, trm.html TRM-01 #1~#3·#16)
 */
export function TermsTypeTable({ rows, selectedType, onSelect }: TermsTypeTableProps) {
  const columns: ColumnsType<TermsTypeRow> = useMemo(
    () => [
      {
        title: '약관 종류',
        dataIndex: 'name',
        key: 'name',
        align: 'left',
        render: (_val, record) => (
          <span className="terms-type-name-cell">
            <span>{record.name}</span>
            {!record.active && (
              <span className="terms-type-inactive"> (사용 안 함)</span>
            )}
          </span>
        ),
      },
      {
        title: '시행 중',
        key: 'activeVersion',
        align: 'center',
        width: 118,
        render: (_val, record) =>
          record.activeVersion ? (
            <span className="terms-type-meta-cell">
              v{record.activeVersion.VERSION_NO} · {ymdToDate(record.activeVersion.EFFECT_DAY)}
            </span>
          ) : (
            '-'
          ),
      },
      {
        title: '다음 버전',
        key: 'pendingVersion',
        align: 'center',
        width: 148,
        render: (_val, record) => {
          if (!record.pendingVersion || !record.pendingStatus) {
            return '-';
          }
          if (record.pendingStatus === 'scheduled') {
            return (
              <span className="terms-type-meta-cell">
                v{record.pendingVersion.VERSION_NO} 시행 예정 ·{' '}
                {ymdToDate(record.pendingVersion.EFFECT_DAY)}
              </span>
            );
          }
          return (
            <span className="terms-type-meta-cell">
              v{record.pendingVersion.VERSION_NO} 작성 중
            </span>
          );
        },
      },
    ],
    []
  );

  return (
    <section className="terms-pane terms-pane-left" aria-label="약관 종류 목록">
      <div className="terms-pane-title">약관 종류</div>

      <Table<TermsTypeRow>
        rowKey="code"
        size="small"
        bordered
        columns={columns}
        dataSource={rows}
        pagination={false}
        locale={{
          emptyText: <div className="data-table-empty">표시할 데이터가 없습니다.</div>,
        }}
        onRow={(record) => ({
          onClick: () => onSelect(record.code),
        })}
        rowClassName={(record) =>
          record.code === selectedType
            ? 'data-table-row-clickable terms-type-row-selected'
            : 'data-table-row-clickable'
        }
      />

      {rows.length === 0 && (
        <div className="terms-type-empty-hint">
          공통코드 관리에서 &apos;약관 종류&apos;(termsType) 코드를 추가하세요.
        </div>
      )}
    </section>
  );
}
