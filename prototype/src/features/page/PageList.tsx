import { Button, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { usePerm } from '../../app/permission';
import { DataTable } from '../../components/DataTable';
import { KeywordSearch, type KeywordFieldOption } from '../../components/KeywordSearch';
import { PagePanel } from '../../components/PagePanel';
import { SearchBar, SearchItem } from '../../components/SearchBar';
import { YnSelect, type YnSelectValue } from '../../components/YnSelect';
import { YnTag } from '../../components/YnTag';
import { useDb } from '../../data/db';
import {
  adminName,
  PAGE_PUBLISH_STATE_LABELS,
  pageCurrentRevision,
  pageLangsDisplay,
  pagePublishState,
  type PagePublishState,
} from '../../data/selectors';
import type { NwdPage } from '../../data/types';
import { includesText } from '../../lib/filters';
import { fmtDateTime } from '../../lib/format';

const KEYWORD_FIELDS: KeywordFieldOption[] = [
  { value: 'pageName', label: '페이지명' },
];

/** 게시 상태 태그 (미게시 회색 / 게시됨 파란 채움 / 게시됨 · 변경 있음 파란 테두리) */
export function PagePublishStateTag({ state }: { state: PagePublishState }) {
  const label = PAGE_PUBLISH_STATE_LABELS[state];
  if (state === 'published') {
    return (
      <Tag color="blue" className="pge-status-tag pge-status-published">
        {label}
      </Tag>
    );
  }
  if (state === 'modified') {
    return (
      <Tag className="pge-status-tag pge-status-modified">
        {label}
      </Tag>
    );
  }
  return (
    <Tag className="pge-status-tag pge-status-unpublished">
      {label}
    </Tag>
  );
}

export type PageListProps = {
  onCreate: () => void;
  onSelect: (pageId: string) => void;
};

/**
 * PGE-01 페이지 목록 (기획서 6.19절, pge.html PGE-01)
 */
export function PageList({ onCreate, onSelect }: PageListProps) {
  const perm = usePerm();
  const tables = useDb((s) => s.tables);

  const [useYnFilter, setUseYnFilter] = useState<YnSelectValue>('all');
  const [keyword, setKeyword] = useState('');

  const filteredRows = useMemo(() => {
    return tables.NWD_PAGE.filter((page) => {
      if (useYnFilter !== 'all' && page.USEYN !== useYnFilter) {
        return false;
      }
      if (keyword.trim() && !includesText(page.PAGE_NAME, keyword)) {
        return false;
      }
      return true;
    }).sort((a, b) => {
      if (a.CREATED !== b.CREATED) return a.CREATED.localeCompare(b.CREATED);
      return a.PAGEID.localeCompare(b.PAGEID);
    });
  }, [tables.NWD_PAGE, useYnFilter, keyword]);

  const columns: ColumnsType<NwdPage> = useMemo(
    () => [
      {
        title: '페이지 ID',
        dataIndex: 'PAGEID',
        key: 'PAGEID',
        width: 160,
        render: (id: string) => <span className="mono">{id}</span>,
      },
      {
        title: '페이지명',
        dataIndex: 'PAGE_NAME',
        key: 'PAGE_NAME',
        minWidth: 160,
      },
      {
        title: '게시 상태',
        key: 'publishState',
        width: 150,
        align: 'center',
        render: (_val, record) => {
          const state = pagePublishState(record, tables.NWD_PAGE_REVISION);
          return <PagePublishStateTag state={state} />;
        },
      },
      {
        title: '게시 언어',
        key: 'publishLangs',
        width: 190,
        align: 'center',
        render: (_val, record) => {
          const rev = pageCurrentRevision(record, tables.NWD_PAGE_REVISION);
          return rev ? pageLangsDisplay(rev.DATA.langs) : '-';
        },
      },
      {
        title: '최근 게시',
        key: 'latestPublish',
        width: 240,
        align: 'center',
        render: (_val, record) => {
          const rev = pageCurrentRevision(record, tables.NWD_PAGE_REVISION);
          if (!rev) return '-';
          const actor = adminName(tables, rev.PUBLISHED_BY);
          return `#${rev.REV_NO} · ${fmtDateTime(rev.PUBLISHED_AT)} · ${actor}`;
        },
      },
      {
        title: '작성 중 저장',
        dataIndex: 'DRAFT_CHANGED',
        key: 'DRAFT_CHANGED',
        width: 146,
        align: 'center',
        render: (dt: string) => fmtDateTime(dt),
      },
      {
        title: '사용여부',
        dataIndex: 'USEYN',
        key: 'USEYN',
        width: 84,
        align: 'center',
        render: (val: string) => <YnTag value={val} />,
      },
      {
        title: '등록일시',
        dataIndex: 'CREATED',
        key: 'CREATED',
        width: 146,
        align: 'center',
        render: (dt: string) => fmtDateTime(dt),
      },
    ],
    [tables]
  );

  return (
    <PagePanel title="페이지 관리">
      <SearchBar>
        <SearchItem label="사용여부">
          <YnSelect value={useYnFilter} onChange={setUseYnFilter} />
        </SearchItem>
        <SearchItem label="페이지명">
          <KeywordSearch
            fields={KEYWORD_FIELDS}
            onSearch={(_field, text) => setKeyword(text)}
            placeholder="페이지명 입력"
          />
        </SearchItem>
      </SearchBar>

      {perm.update && (
        <div className="list-action-bar">
          <Button type="primary" onClick={onCreate}>
            등록
          </Button>
        </div>
      )}

      <DataTable<NwdPage>
        columns={columns}
        rows={filteredRows}
        rowKey="PAGEID"
        numbered
        onRowClick={(record) => onSelect(record.PAGEID)}
      />
    </PagePanel>
  );
}
