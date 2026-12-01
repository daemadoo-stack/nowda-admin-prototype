import { Button } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { usePerm } from '../../app/permission';
import { DataTable } from '../../components/DataTable';
import {
  KeywordSearch,
  type KeywordFieldOption,
} from '../../components/KeywordSearch';
import { PagePanel } from '../../components/PagePanel';
import { SearchBar, SearchItem } from '../../components/SearchBar';
import { YnSelect, type YnSelectValue } from '../../components/YnSelect';
import { YnTag } from '../../components/YnTag';
import { useDb } from '../../data/db';
import type { VjDgtBadgePolicy, YN } from '../../data/types';
import { includesText } from '../../lib/filters';
import { fmtNumber, fmtPeriod } from '../../lib/format';

const KEYWORD_FIELDS: KeywordFieldOption[] = [
  { value: 'badgeNameKr', label: '배지 명칭(국문)' },
];

export type BadgeListProps = {
  onCreate: () => void;
  onSelect: (badgeId: string) => void;
};

/**
 * BDG-01 배지 정책 목록 (기획서 6.9절, bdg.html BDG-01)
 */
export function BadgeList({ onCreate, onSelect }: BadgeListProps) {
  const perm = usePerm();
  const policies = useDb((s) => s.tables.VJ_DGT_BADGE_POLICY);

  const [useYn, setUseYn] = useState<YnSelectValue>('all');
  const [keyword, setKeyword] = useState<string>('');

  const filteredRows = useMemo(() => {
    return policies
      .filter((policy) => {
        if (useYn !== 'all' && policy.USEYN !== useYn) return false;
        if (!includesText(policy.BADGE_NAME_KR, keyword)) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.CREATED !== b.CREATED) {
          return a.CREATED < b.CREATED ? 1 : -1;
        }
        return b.BADGEID.localeCompare(a.BADGEID);
      });
  }, [policies, useYn, keyword]);

  const columns: ColumnsType<VjDgtBadgePolicy> = useMemo(
    () => [
      {
        title: '명칭',
        dataIndex: 'BADGE_NAME_KR',
        key: 'BADGE_NAME_KR',
        align: 'left',
      },
      {
        title: '구분',
        dataIndex: 'MISSIONYN',
        key: 'MISSIONYN',
        width: 90,
        align: 'center',
        render: (val: YN) => (val === 'y' ? '미션' : '일반'),
      },
      {
        title: '대상범위',
        dataIndex: 'TARGET_SCOPE',
        key: 'TARGET_SCOPE',
        width: 96,
        align: 'center',
        render: (val: 'all' | 'select') => (val === 'select' ? '지정' : '전체'),
      },
      {
        title: '기준기간',
        key: 'period',
        width: 210,
        align: 'center',
        render: (_val, record) => fmtPeriod(record.STDAY, record.FNSDAY),
      },
      {
        title: '보상포인트',
        dataIndex: 'REWARDPOINT',
        key: 'REWARDPOINT',
        width: 110,
        align: 'right',
        render: (val: number) => fmtNumber(val),
      },
      {
        title: '사용여부',
        dataIndex: 'USEYN',
        key: 'USEYN',
        width: 90,
        align: 'center',
        render: (val: string) => <YnTag value={val} />,
      },
    ],
    []
  );

  return (
    <PagePanel title="배지 정책 관리">
      <SearchBar>
        <SearchItem label="사용여부">
          <YnSelect value={useYn} onChange={setUseYn} />
        </SearchItem>

        <SearchItem label="배지 명칭(국문)">
          <KeywordSearch
            fields={KEYWORD_FIELDS}
            onSearch={(_field, text) => setKeyword(text)}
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

      <DataTable<VjDgtBadgePolicy>
        columns={columns}
        rows={filteredRows}
        rowKey="BADGEID"
        numbered
        onRowClick={(record) => onSelect(record.BADGEID)}
      />
    </PagePanel>
  );
}
