import { Button, Select, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useState } from 'react';
import { usePerm } from '../../app/permission';
import { DataTable } from '../../components/DataTable';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import {
  KeywordSearch,
  type KeywordFieldOption,
} from '../../components/KeywordSearch';
import { PagePanel } from '../../components/PagePanel';
import { SearchBar, SearchItem } from '../../components/SearchBar';
import { YnSelect, type YnSelectValue } from '../../components/YnSelect';
import { YnTag } from '../../components/YnTag';
import { useDb } from '../../data/db';
import {
  activeCodes,
  buildContentsMap,
  partnerDisplayName,
  partnerUsesContentName,
} from '../../data/selectors';
import type { VjDgtPartner } from '../../data/types';
import {
  equalsId,
  includesText,
  inDateRange,
  type DateRange,
} from '../../lib/filters';
import { fmtDate, fmtNumber, fmtPeriod } from '../../lib/format';
import {
  parseCategoryCsv,
  resolveSpotCategories,
  SPOT_CATEGORY_GROUP_ID,
} from './partnerRepo';

type PartnerKeywordField = 'name' | 'id';

const KEYWORD_FIELDS: KeywordFieldOption[] = [
  { value: 'name', label: '제휴처명' },
  { value: 'id', label: '제휴처ID' },
];

export type PartnerListProps = {
  onCreate: () => void;
  onSelect: (partnerId: string) => void;
};

/**
 * PTN-01 제휴처 목록 (기획서 6.7절, ptn.html PTN-01, D-07②, Q-PTN-01)
 */
export function PartnerList({ onCreate, onSelect }: PartnerListProps) {
  const perm = usePerm();
  const partners = useDb((s) => s.tables.VJ_DGT_PARTNERS);
  const contents = useDb((s) => s.tables.MOCK_VJ_CONTENTS);
  const codeGroups = useDb((s) => s.tables.NWD_CODE_GROUP);
  const codes = useDb((s) => s.tables.NWD_CODE);

  const [useYn, setUseYn] = useState<YnSelectValue>('all');
  const [createdRange, setCreatedRange] = useState<DateRange>([null, null]);
  const [category, setCategory] = useState<string>('all');
  const [keyword, setKeyword] = useState<{
    field: PartnerKeywordField;
    text: string;
  }>({
    field: 'name',
    text: '',
  });

  const contentsMap = useMemo(() => buildContentsMap(contents), [contents]);

  const activeSpotCodes = useMemo(
    () =>
      activeCodes(
        { NWD_CODE_GROUP: codeGroups, NWD_CODE: codes },
        SPOT_CATEGORY_GROUP_ID
      ),
    [codeGroups, codes]
  );

  // 선택 중인 스팟 분류가 공통코드에서 사용 안 함으로 바뀌면 '전체'로 복귀 (Q-PTN-01)
  useEffect(() => {
    if (
      category !== 'all' &&
      !activeSpotCodes.some((c) => c.CODE === category)
    ) {
      setCategory('all');
    }
  }, [category, activeSpotCodes]);

  const spotCategoryOptions = useMemo(
    () => [
      { value: 'all', label: '전체' },
      ...activeSpotCodes.map((c) => ({ value: c.CODE, label: c.CODE_NAME })),
    ],
    [activeSpotCodes]
  );

  const filteredRows = useMemo(() => {
    const kwText = keyword.text.trim();

    return partners.filter((partner) => {
      if (useYn !== 'all' && partner.USEYN !== useYn) return false;
      if (!inDateRange(partner.CREATED, createdRange)) return false;

      if (category !== 'all') {
        const tokens = parseCategoryCsv(partner.CATEGORY);
        if (!tokens.includes(category)) return false;
      }

      if (kwText) {
        if (keyword.field === 'id') {
          if (
            !equalsId(partner.PARTNERID.toUpperCase(), kwText.toUpperCase())
          ) {
            return false;
          }
        } else {
          const displayName = partnerDisplayName(partner, contentsMap);
          if (!includesText(displayName, kwText)) {
            return false;
          }
        }
      }

      return true;
    });
  }, [partners, useYn, createdRange, category, keyword, contentsMap]);

  const columns: ColumnsType<VjDgtPartner> = useMemo(
    () => [
      {
        title: '명칭',
        key: 'displayName',
        align: 'left',
        render: (_val, record) => {
          const displayName = partnerDisplayName(record, contentsMap);
          const usesContentName =
            partnerUsesContentName(record) &&
            Boolean(
              record.CONTENTSID &&
                contentsMap.get(record.CONTENTSID)?.TITLE_KR?.trim()
            );

          return (
            <span>
              {displayName}
              {usesContentName && (
                <span className="partner-content-name-badge"> (콘텐츠명)</span>
              )}
            </span>
          );
        },
      },
      {
        title: '스팟 분류',
        dataIndex: 'CATEGORY',
        key: 'CATEGORY',
        align: 'left',
        render: (csv: string | null) => {
          const items = resolveSpotCategories(
            { NWD_CODE_GROUP: codeGroups, NWD_CODE: codes },
            csv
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
        title: '제휴 기간',
        key: 'period',
        width: 210,
        align: 'center',
        render: (_val, record) => fmtPeriod(record.STDAY, record.FNSDAY),
      },
      {
        title: '인증 시 포인트',
        dataIndex: 'REWARDPOINT',
        key: 'REWARDPOINT',
        width: 124,
        align: 'right',
        render: (val: number) => `${fmtNumber(val)}P`,
      },
      {
        title: '사용여부',
        dataIndex: 'USEYN',
        key: 'USEYN',
        width: 90,
        align: 'center',
        render: (val: string) => <YnTag value={val} />,
      },
      {
        title: '등록일자',
        dataIndex: 'CREATED',
        key: 'CREATED',
        width: 120,
        align: 'center',
        sorter: (a, b) =>
          a.CREATED.localeCompare(b.CREATED) ||
          a.PARTNERID.localeCompare(b.PARTNERID),
        render: (val: string) => fmtDate(val),
      },
    ],
    [contentsMap, codeGroups, codes]
  );

  return (
    <PagePanel title="제휴처 정보/혜택 관리">
      <SearchBar>
        <SearchItem label="사용여부">
          <YnSelect value={useYn} onChange={setUseYn} />
        </SearchItem>

        <SearchItem label="등록일">
          <DateRangeFilter value={createdRange} onChange={setCreatedRange} />
        </SearchItem>

        <SearchItem label="스팟 분류">
          <Select<string>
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
            onSearch={(field, text) =>
              setKeyword({ field: field as PartnerKeywordField, text })
            }
          />
        </SearchItem>
      </SearchBar>

      <div className="list-action-bar">
        {perm.update && (
          <Button type="primary" onClick={onCreate}>
            등록
          </Button>
        )}
      </div>

      <DataTable<VjDgtPartner>
        columns={columns}
        rows={filteredRows}
        rowKey="PARTNERID"
        numbered
        defaultSort={{ columnKey: 'CREATED', order: 'descend' }}
        onRowClick={(record) => onSelect(record.PARTNERID)}
      />
    </PagePanel>
  );
}
