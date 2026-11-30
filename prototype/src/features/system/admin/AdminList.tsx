import { Button, Select } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { sortRoles, usePerm } from '../../../app/permission';
import { DataTable } from '../../../components/DataTable';
import { KeywordSearch, type KeywordFieldOption } from '../../../components/KeywordSearch';
import { PagePanel } from '../../../components/PagePanel';
import { SearchBar, SearchItem } from '../../../components/SearchBar';
import { YnSelect, type YnSelectValue } from '../../../components/YnSelect';
import { YnTag } from '../../../components/YnTag';
import { useDb } from '../../../data/db';
import type { NwdAdmin } from '../../../data/types';
import { equalsId, includesText } from '../../../lib/filters';
import { fmtDateTime } from '../../../lib/format';
import { maskEmail } from '../../../lib/masking';

type AdminKeywordField = 'id' | 'name';

const KEYWORD_FIELDS: KeywordFieldOption[] = [
  { value: 'id', label: '아이디' },
  { value: 'name', label: '이름' },
];

export type AdminListProps = {
  onCreate: () => void;
  onSelect: (adminId: string) => void;
};

/**
 * SYS-01 관리자 계정 목록 (기획서 6.11절, sys.html SYS-01)
 */
export function AdminList({ onCreate, onSelect }: AdminListProps) {
  const perm = usePerm();
  const admins = useDb((s) => s.tables.NWD_ADMIN);
  const roles = useDb((s) => s.tables.NWD_ROLE);

  const [useYn, setUseYn] = useState<YnSelectValue>('all');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [keyword, setKeyword] = useState<{ field: AdminKeywordField; text: string }>({
    field: 'id',
    text: '',
  });

  // Q-SYS-01: 권한 검색 선택지는 사용여부 Y 권한만 (삭제된 권한 제외)
  const activeRoles = useMemo(
    () => sortRoles(roles.filter((r) => r.USEYN === 'y')),
    [roles]
  );

  const roleOptions = useMemo(
    () => [
      { value: 'all', label: '전체' },
      ...activeRoles.map((r) => ({ value: r.ROLE_ID, label: r.ROLE_NAME })),
    ],
    [activeRoles]
  );

  const effectiveRoleFilter =
    roleFilter === 'all' || activeRoles.some((r) => r.ROLE_ID === roleFilter)
      ? roleFilter
      : 'all';

  const roleNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of roles) {
      map.set(r.ROLE_ID, r.ROLE_NAME);
    }
    return map;
  }, [roles]);

  // 정렬: CREATED 내림차순 (동일 시각 시 나중에 등록된 행이 위로)
  const filteredRows = useMemo(() => {
    const kwText = keyword.text.trim();

    return admins
      .map((admin, index) => ({ admin, index }))
      .filter(({ admin }) => {
        if (useYn !== 'all' && admin.USEYN !== useYn) return false;
        if (effectiveRoleFilter !== 'all' && admin.ROLE_ID !== effectiveRoleFilter) return false;

        if (kwText) {
          if (keyword.field === 'id') {
            // R-05: 아이디는 일치 검색
            if (!equalsId(admin.ADMIN_ID, kwText)) return false;
          } else if (keyword.field === 'name') {
            // R-05: 이름은 포함 검색
            if (!includesText(admin.ADMIN_NAME, kwText)) return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const diff = b.admin.CREATED.localeCompare(a.admin.CREATED);
        if (diff !== 0) return diff;
        return b.index - a.index;
      })
      .map((x) => x.admin);
  }, [admins, useYn, effectiveRoleFilter, keyword]);

  const columns: ColumnsType<NwdAdmin> = useMemo(
    () => [
      {
        title: '아이디',
        dataIndex: 'ADMIN_ID',
        key: 'ADMIN_ID',
        width: 140,
        align: 'center',
        render: (val: string) => <span className="mono-text">{val}</span>,
      },
      {
        title: '이름',
        dataIndex: 'ADMIN_NAME',
        key: 'ADMIN_NAME',
        width: 130,
        align: 'center',
      },
      {
        title: '이메일',
        dataIndex: 'EMAIL',
        key: 'EMAIL',
        width: 220,
        align: 'left',
        render: (val: string | null) => (
          <span className="mono-text">{maskEmail(val)}</span>
        ),
      },
      {
        title: '권한',
        dataIndex: 'ROLE_ID',
        key: 'ROLE_ID',
        width: 140,
        align: 'center',
        render: (val: string) => roleNameMap.get(val) ?? val,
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
        title: '최근 로그인',
        dataIndex: 'LAST_LOGIN_AT',
        key: 'LAST_LOGIN_AT',
        width: 150,
        align: 'center',
        render: (val: string | null) => fmtDateTime(val),
      },
      {
        title: '등록일시',
        dataIndex: 'CREATED',
        key: 'CREATED',
        width: 150,
        align: 'center',
        render: (val: string) => fmtDateTime(val),
      },
    ],
    [roleNameMap]
  );

  return (
    <PagePanel title="관리자 계정 관리">
      <SearchBar>
        <SearchItem label="사용여부">
          <YnSelect value={useYn} onChange={setUseYn} />
        </SearchItem>
        <SearchItem label="권한">
          <Select
            aria-label="권한"
            value={effectiveRoleFilter}
            options={roleOptions}
            onChange={setRoleFilter}
            style={{ width: 140 }}
          />
        </SearchItem>
        <SearchItem>
          <KeywordSearch
            fields={KEYWORD_FIELDS}
            onSearch={(field, text) =>
              setKeyword({ field: field as AdminKeywordField, text })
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

      <DataTable<NwdAdmin>
        columns={columns}
        rows={filteredRows}
        rowKey="ADMIN_ID"
        numbered
        onRowClick={(record) => onSelect(record.ADMIN_ID)}
      />
    </PagePanel>
  );
}
