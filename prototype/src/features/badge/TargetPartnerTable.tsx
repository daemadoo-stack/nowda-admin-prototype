import { Button, Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo } from 'react';
import { YnTag } from '../../components/YnTag';
import { useDb } from '../../data/db';
import { PartnerNameText } from '../../components/PartnerNameText';
import { buildContentsMap } from '../../data/selectors';
import type { VjDgtPartner } from '../../data/types';
import { fmtNumber } from '../../lib/format';
import { resolveSpotCategories } from '../partner/partnerRepo';

type TargetPartnerRow = {
  partnerId: string;
  partner: VjDgtPartner | null;
};

export type TargetPartnerTableProps = {
  partnerIds: string[];
  canEdit: boolean;
  error?: string;
  onOpenSearch: () => void;
  onRemove: (partnerId: string) => void;
};

/**
 * BDG-02 인증 대상 '지정' 제휴처 목록 표 (기획서 6.9절, bdg.html BDG-02 ⑭~⑱, Q-BDG-04)
 * - 순서 = 고른 순서(저장된 배열 순서), 페이지 나누기 없음
 * - 사용여부 Y는 파란 Y 태그(YnTag), N은 회색 '사용 안 함' 태그
 * - [삭제]는 목록에서 빼기만 하며 제휴처 데이터를 변경하지 않음
 */
export function TargetPartnerTable({
  partnerIds,
  canEdit,
  error,
  onOpenSearch,
  onRemove,
}: TargetPartnerTableProps) {
  const partners = useDb((s) => s.tables.VJ_DGT_PARTNERS);
  const contents = useDb((s) => s.tables.MOCK_VJ_CONTENTS);
  const codeGroups = useDb((s) => s.tables.NWD_CODE_GROUP);
  const codes = useDb((s) => s.tables.NWD_CODE);

  const partnerMap = useMemo(
    () => new Map(partners.map((p) => [p.PARTNERID, p])),
    [partners]
  );

  const contentsMap = useMemo(() => buildContentsMap(contents), [contents]);

  const rows: TargetPartnerRow[] = useMemo(
    () =>
      partnerIds.map((partnerId) => ({
        partnerId,
        partner: partnerMap.get(partnerId) ?? null,
      })),
    [partnerIds, partnerMap]
  );

  const columns: ColumnsType<TargetPartnerRow> = useMemo(() => {
    const base: ColumnsType<TargetPartnerRow> = [
      {
        title: '제휴처ID',
        dataIndex: 'partnerId',
        key: 'partnerId',
        width: 120,
        align: 'center',
        render: (val: string) => <span className="mono-text">{val}</span>,
      },
      {
        title: '명칭',
        key: 'displayName',
        align: 'left',
        render: (_val, row) =>
          row.partner ? (
            <PartnerNameText partner={row.partner} contentsMap={contentsMap} />
          ) : (
            '(제휴처를 찾을 수 없음)'
          ),
      },
      {
        title: '스팟 분류',
        key: 'category',
        align: 'left',
        render: (_val, row) => {
          if (!row.partner) return '-';
          const items = resolveSpotCategories(
            { NWD_CODE_GROUP: codeGroups, NWD_CODE: codes },
            row.partner.CATEGORY
          );
          if (items.length === 0) return '-';
          return (
            <div className="partner-category-tags">
              {items.map((item) => (
                <Tag
                  key={item.code}
                  style={{ marginInlineEnd: 0 }}
                  className={
                    item.inactive ? 'partner-category-tag-inactive' : undefined
                  }
                >
                  {item.label}
                </Tag>
              ))}
            </div>
          );
        },
      },
      {
        title: '사용여부',
        key: 'useYn',
        width: 100,
        align: 'center',
        render: (_val, row) => {
          if (!row.partner) return '-';
          if (row.partner.USEYN === 'y') {
            return <YnTag value="y" />;
          }
          return (
            <Tag color="default" style={{ marginInlineEnd: 0 }}>
              사용 안 함
            </Tag>
          );
        },
      },
    ];

    if (canEdit) {
      base.push({
        title: '삭제',
        key: 'remove',
        width: 80,
        align: 'center',
        render: (_val, row) => (
          <Button size="small" onClick={() => onRemove(row.partnerId)}>
            삭제
          </Button>
        ),
      });
    }

    return base;
  }, [contentsMap, codeGroups, codes, canEdit, onRemove]);

  return (
    <div className="badge-target-wrap">
      <div className="badge-target-toolbar">
        <div className="badge-target-count">
          지정 제휴처 <strong>{fmtNumber(partnerIds.length)}</strong>곳
        </div>
        {canEdit && <Button onClick={onOpenSearch}>제휴처 검색</Button>}
      </div>

      <Table<TargetPartnerRow>
        rowKey="partnerId"
        size="small"
        bordered
        columns={columns}
        dataSource={rows}
        pagination={false}
        scroll={{ x: 'max-content' }}
        locale={{
          emptyText: (
            <div className="data-table-empty">표시할 데이터가 없습니다.</div>
          ),
        }}
      />

      {error && (
        <div className="sys-form-error badge-target-error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
