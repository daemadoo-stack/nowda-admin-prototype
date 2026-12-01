import { Button, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { useAllMenus } from '../../../app/menu';
import { sortRoles, summarizeRolePerms, usePerm } from '../../../app/permission';
import { DataTable } from '../../../components/DataTable';
import { KeywordSearch, type KeywordFieldOption } from '../../../components/KeywordSearch';
import { PagePanel } from '../../../components/PagePanel';
import { SearchBar, SearchItem } from '../../../components/SearchBar';
import { YnSelect, type YnSelectValue } from '../../../components/YnSelect';
import { YnTag } from '../../../components/YnTag';
import { useDb } from '../../../data/db';
import type { NwdRole } from '../../../data/types';
import { includesText } from '../../../lib/filters';
import { fmtNumber } from '../../../lib/format';

const KEYWORD_FIELDS: KeywordFieldOption[] = [{ value: 'name', label: '권한명' }];

export type RoleListProps = {
  onCreate: () => void;
  onSelect: (roleId: string) => void;
};

/**
 * SYS-03 권한 목록 (기획서 6.12절, sys.html SYS-03)
 */
export function RoleList({ onCreate, onSelect }: RoleListProps) {
  const perm = usePerm();
  const roles = useDb((s) => s.tables.NWD_ROLE);
  const roleMenus = useDb((s) => s.tables.NWD_ROLE_MENU);
  const admins = useDb((s) => s.tables.NWD_ADMIN);
  const allMenus = useAllMenus();

  const [useYn, setUseYn] = useState<YnSelectValue>('all');
  const [keywordText, setKeywordText] = useState<string>('');

  // 권한별 지정 관리자 수 (사용여부 Y 관리자만)
  const activeAdminCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const admin of admins) {
      if (admin.USEYN !== 'y') continue;
      map.set(admin.ROLE_ID, (map.get(admin.ROLE_ID) ?? 0) + 1);
    }
    return map;
  }, [admins]);

  // 권한별 조회 가능 화면 수 요약
  const readableCountMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const role of roles) {
      const summary = summarizeRolePerms(role, roleMenus, allMenus);
      map.set(role.ROLE_ID, summary.isSystem ? '전체' : fmtNumber(summary.readableCount));
    }
    return map;
  }, [roles, roleMenus, allMenus]);

  // 정렬: SUPER 먼저, 그다음 CREATED 오름차순
  const filteredRows = useMemo(() => {
    const filtered = roles.filter((role) => {
      if (useYn !== 'all' && role.USEYN !== useYn) return false;
      if (keywordText.trim() && !includesText(role.ROLE_NAME, keywordText)) return false;
      return true;
    });
    return sortRoles(filtered);
  }, [roles, useYn, keywordText]);

  const columns: ColumnsType<NwdRole> = useMemo(
    () => [
      {
        title: '권한 ID',
        dataIndex: 'ROLE_ID',
        key: 'ROLE_ID',
        width: 140,
        align: 'center',
        render: (val: string) => <span className="mono-text">{val}</span>,
      },
      {
        title: '권한명',
        dataIndex: 'ROLE_NAME',
        key: 'ROLE_NAME',
        width: 160,
        align: 'center',
      },
      {
        title: '설명',
        dataIndex: 'DESCRIPTION',
        key: 'DESCRIPTION',
        align: 'left',
        render: (val: string | null) => val || '-',
      },
      {
        title: '시스템',
        dataIndex: 'SYSTEM_YN',
        key: 'SYSTEM_YN',
        width: 90,
        align: 'center',
        render: (val: string) =>
          val === 'y' ? <Tag style={{ marginInlineEnd: 0 }}>시스템</Tag> : null,
      },
      {
        title: '조회 가능 화면 수',
        key: 'readableCount',
        width: 130,
        align: 'center',
        render: (_val: unknown, record: NwdRole) =>
          readableCountMap.get(record.ROLE_ID) ?? '0',
      },
      {
        title: '지정 관리자 수',
        key: 'adminCount',
        width: 120,
        align: 'center',
        render: (_val: unknown, record: NwdRole) =>
          fmtNumber(activeAdminCountMap.get(record.ROLE_ID) ?? 0),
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
    [readableCountMap, activeAdminCountMap]
  );

  return (
    <PagePanel title="권한 관리">
      <SearchBar>
        <SearchItem label="사용여부">
          <YnSelect value={useYn} onChange={setUseYn} />
        </SearchItem>
        <SearchItem label="권한명">
          <KeywordSearch
            fields={KEYWORD_FIELDS}
            onSearch={(_field, text) => setKeywordText(text)}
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

      <DataTable<NwdRole>
        columns={columns}
        rows={filteredRows}
        rowKey="ROLE_ID"
        numbered
        onRowClick={(record) => onSelect(record.ROLE_ID)}
      />
    </PagePanel>
  );
}
