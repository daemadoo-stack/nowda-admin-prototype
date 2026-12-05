import { CloseOutlined } from '@ant-design/icons';
import { Button, Modal, Select, Tag } from 'antd';
import type { ColumnsType, TableProps } from 'antd/es/table';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useDb } from '../data/db';
import {
  activeCodes,
  buildContentsMap,
  categoryNames,
  partnerDisplayName,
} from '../data/selectors';
import type { VjDgtPartner } from '../data/types';
import { equalsId, includesText } from '../lib/filters';
import { DataTable } from './DataTable';
import { KeywordSearch } from './KeywordSearch';
import { PartnerNameText } from './PartnerNameText';
import { SearchBar, SearchItem } from './SearchBar';
import { YnSelect, type YnSelectValue } from './YnSelect';
import { YnTag } from './YnTag';

export type PartnerSearchModalProps = {
  open: boolean;
  onClose: () => void;
  multiple?: boolean;
  excludeIds?: string[];
  onSelect: (partners: VjDgtPartner[]) => void;
};

const KEYWORD_FIELDS = [
  { value: 'name', label: '제휴처명' },
  { value: 'id', label: '제휴처ID' },
];

type PartnerSearchBodyProps = {
  multiple: boolean;
  excludeIds?: string[];
  selectedIds: string[];
  setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
  onClose: () => void;
  onSelect: (partners: VjDgtPartner[]) => void;
};

function PartnerSearchBody({
  multiple,
  excludeIds,
  selectedIds,
  setSelectedIds,
  onClose,
  onSelect,
}: PartnerSearchBodyProps) {
  const tables = useDb((s) => s.tables);
  const [useYn, setUseYn] = useState<YnSelectValue>('y');
  const [category, setCategory] = useState<string>('all');
  const [keywordField, setKeywordField] = useState<string>('name');
  const [keywordText, setKeywordText] = useState<string>('');

  const contentsMap = useMemo(
    () => buildContentsMap(tables.MOCK_VJ_CONTENTS),
    [tables.MOCK_VJ_CONTENTS]
  );

  const spotCategoryOptions = useMemo(() => {
    const codes = activeCodes(tables, 'nowdaSpotCategory');
    return [
      { value: 'all', label: '전체' },
      ...codes.map((c) => ({ value: c.CODE, label: c.CODE_NAME })),
    ];
  }, [tables]);

  const excludeSet = useMemo(() => new Set(excludeIds ?? []), [excludeIds]);

  const filteredRows = useMemo(() => {
    const filtered = tables.VJ_DGT_PARTNERS.filter((p) => {
      if (excludeSet.has(p.PARTNERID)) return false;
      if (useYn !== 'all' && p.USEYN !== useYn) return false;

      if (category !== 'all') {
        const tokens = (p.CATEGORY ?? '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        if (!tokens.includes(category)) return false;
      }

      if (keywordText.trim()) {
        if (keywordField === 'id') {
          return equalsId(p.PARTNERID, keywordText);
        }
        const displayName = partnerDisplayName(p, contentsMap);
        return includesText(displayName, keywordText);
      }

      return true;
    });

    // 최신 등록순 (CREATED 내림차순 — Q-CMN-16)
    return [...filtered].sort((a, b) => {
      if (a.CREATED !== b.CREATED) {
        return a.CREATED < b.CREATED ? 1 : -1;
      }
      return b.PARTNERID.localeCompare(a.PARTNERID);
    });
  }, [tables.VJ_DGT_PARTNERS, excludeSet, useYn, category, keywordField, keywordText, contentsMap]);

  const columns: ColumnsType<VjDgtPartner> = useMemo(() => {
    const base: ColumnsType<VjDgtPartner> = [
      {
        title: '제휴처ID',
        dataIndex: 'PARTNERID',
        key: 'PARTNERID',
        width: 120,
        render: (val: string) => <span className="mono-text">{val}</span>,
      },
      {
        title: '명칭',
        key: 'displayName',
        render: (_val, record) => (
          <PartnerNameText partner={record} contentsMap={contentsMap} />
        ),
      },
      {
        title: '스팟 분류',
        dataIndex: 'CATEGORY',
        key: 'CATEGORY',
        render: (csv: string | null) => {
          const names = categoryNames(tables, csv);
          if (names.length === 0) return '-';
          return (
            <div className="partner-category-tags">
              {names.map((name, idx) => (
                <Tag key={`${name}-${idx}`} style={{ marginInlineEnd: 0 }}>
                  {name}
                </Tag>
              ))}
            </div>
          );
        },
      },
      {
        title: '사용여부',
        dataIndex: 'USEYN',
        key: 'USEYN',
        width: 90,
        align: 'center',
        render: (val: string) => <YnTag value={val} />,
      },
    ];

    if (!multiple) {
      base.push({
        title: '선택',
        key: 'action',
        width: 80,
        align: 'center',
        render: (_val, record) => (
          <Button
            size="small"
            disabled={record.USEYN !== 'y'}
            onClick={() => {
              onSelect([record]);
              onClose();
            }}
          >
            선택
          </Button>
        ),
      });
    }

    return base;
  }, [contentsMap, tables, multiple, onSelect, onClose]);

  const rowSelection: TableProps<VjDgtPartner>['rowSelection'] = useMemo(() => {
    if (!multiple) return undefined;
    return {
      selectedRowKeys: selectedIds,
      preserveSelectedRowKeys: true,
      getCheckboxProps: (record) => ({
        disabled: record.USEYN !== 'y',
      }),
      onSelect: (record, selected) => {
        if (record.USEYN !== 'y') return;
        setSelectedIds((prev) => {
          if (selected) {
            return prev.includes(record.PARTNERID) ? prev : [...prev, record.PARTNERID];
          }
          return prev.filter((id) => id !== record.PARTNERID);
        });
      },
      onSelectAll: (selected, _selectedRows, changeRows) => {
        const selectableIds = changeRows
          .filter((r) => r.USEYN === 'y')
          .map((r) => r.PARTNERID);
        const selectableSet = new Set(selectableIds);
        setSelectedIds((prev) => {
          if (selected) {
            const next = [...prev];
            for (const id of selectableIds) {
              if (!next.includes(id)) next.push(id);
            }
            return next;
          }
          return prev.filter((id) => !selectableSet.has(id));
        });
      },
    };
  }, [multiple, selectedIds, setSelectedIds]);

  return (
    <div>
      <SearchBar>
        <SearchItem label="사용여부">
          <YnSelect value={useYn} onChange={setUseYn} />
        </SearchItem>
        <SearchItem label="스팟 분류">
          <Select
            aria-label="스팟 분류"
            value={category}
            options={spotCategoryOptions}
            onChange={setCategory}
            style={{ width: 132 }}
          />
        </SearchItem>
        <SearchItem>
          <KeywordSearch
            fields={KEYWORD_FIELDS}
            onSearch={(field, text) => {
              setKeywordField(field);
              setKeywordText(text);
            }}
          />
        </SearchItem>
      </SearchBar>

      <DataTable<VjDgtPartner>
        rowKey="PARTNERID"
        columns={columns}
        rows={filteredRows}
        rowSelection={rowSelection}
        showTotal
      />
    </div>
  );
}

/**
 * CMN-P02 제휴처 검색 팝업 - 1건·여러 건 모드 (기획서 4.6절·4.7절, cmn.html CMN-P02)
 * - 기본 사용여부 Y, N 제휴처는 목록에 보이지만 선택/체크 비활성 (Q-CMN-20)
 * - 여러 건 모드: 페이지·검색 조건 변경 시에도 체크 유지, 머리글 체크 = 현재 페이지 (Q-CMN-21)
 * - 닫았다 다시 열면 검색 조건·페이지·체크 초기화 (Q-CMN-17)
 */
export function PartnerSearchModal({
  open,
  onClose,
  multiple = false,
  excludeIds,
  onSelect,
}: PartnerSearchModalProps) {
  const partners = useDb((s) => s.tables.VJ_DGT_PARTNERS);
  const [sessionKey, setSessionKey] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (open && !prevOpenRef.current) {
      setSessionKey((k) => k + 1);
      setSelectedIds([]);
    }
    prevOpenRef.current = open;
  }, [open]);

  const handleConfirmMultiple = () => {
    const partnerMap = new Map(partners.map((p) => [p.PARTNERID, p]));
    const picked = selectedIds
      .map((id) => partnerMap.get(id))
      .filter((p): p is VjDgtPartner => Boolean(p));
    onSelect(picked);
    onClose();
  };

  return (
    <Modal
      title="제휴처 검색"
      open={open}
      onCancel={onClose}
      closable={{ 'aria-label': '닫기' }}
      closeIcon={<CloseOutlined aria-label="닫기" />}
      destroyOnHidden
      width={880}
      footer={
        <div className="modal-footer-right">
          <Button onClick={onClose}>닫기</Button>
          {multiple && (
            <Button
              type="primary"
              disabled={selectedIds.length === 0}
              onClick={handleConfirmMultiple}
            >
              선택 추가({selectedIds.length})
            </Button>
          )}
        </div>
      }
    >
      <PartnerSearchBody
        key={sessionKey}
        multiple={multiple}
        excludeIds={excludeIds}
        selectedIds={selectedIds}
        setSelectedIds={setSelectedIds}
        onClose={onClose}
        onSelect={onSelect}
      />
    </Modal>
  );
}
