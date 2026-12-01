import { Button } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { usePerm } from '../../../app/permission';
import { DataTable } from '../../../components/DataTable';
import { KeywordSearch, type KeywordFieldOption } from '../../../components/KeywordSearch';
import { PagePanel } from '../../../components/PagePanel';
import { SearchBar, SearchItem } from '../../../components/SearchBar';
import { YnSelect, type YnSelectValue } from '../../../components/YnSelect';
import { YnTag } from '../../../components/YnTag';
import { useDb } from '../../../data/db';
import type { NwdBoard } from '../../../data/types';
import { includesText } from '../../../lib/filters';
import { fmtDateTime, fmtNumber } from '../../../lib/format';

const KEYWORD_FIELDS: KeywordFieldOption[] = [{ value: 'name', label: '게시판명' }];

export type BoardListProps = {
  onCreate: () => void;
  onSelect: (boardId: string) => void;
};

/**
 * BRD-01 게시판 목록 (기획서 6.18절, brd.html BRD-01)
 */
export function BoardList({ onCreate, onSelect }: BoardListProps) {
  const perm = usePerm();
  const boards = useDb((s) => s.tables.NWD_BOARD);
  const posts = useDb((s) => s.tables.NWD_BOARD_POST);

  const [useYn, setUseYn] = useState<YnSelectValue>('all');
  const [keywordText, setKeywordText] = useState('');

  // 게시판별 사용여부 Y 게시글 수
  const activePostCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const post of posts) {
      if (post.USEYN !== 'y') continue;
      map.set(post.BOARD_ID, (map.get(post.BOARD_ID) ?? 0) + 1);
    }
    return map;
  }, [posts]);

  // 정렬: SORT_ORDER 오름차순 → BOARD_ID 오름차순
  const filteredRows = useMemo(() => {
    return boards
      .filter((board) => {
        if (useYn !== 'all' && board.USEYN !== useYn) return false;
        if (keywordText.trim() && !includesText(board.BOARD_NAME, keywordText)) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.SORT_ORDER !== b.SORT_ORDER) return a.SORT_ORDER - b.SORT_ORDER;
        return a.BOARD_ID.localeCompare(b.BOARD_ID);
      });
  }, [boards, useYn, keywordText]);

  const columns: ColumnsType<NwdBoard> = useMemo(
    () => [
      {
        title: '게시판 ID',
        dataIndex: 'BOARD_ID',
        key: 'BOARD_ID',
        width: 130,
        align: 'center',
        render: (val: string) => <span className="mono-text">{val}</span>,
      },
      {
        title: '게시판명',
        dataIndex: 'BOARD_NAME',
        key: 'BOARD_NAME',
        align: 'left',
      },
      {
        title: '메뉴 순서',
        dataIndex: 'SORT_ORDER',
        key: 'SORT_ORDER',
        width: 90,
        align: 'center',
        render: (val: number) => fmtNumber(val),
      },
      {
        title: '다국어',
        dataIndex: 'USE_MULTILANG_YN',
        key: 'USE_MULTILANG_YN',
        width: 80,
        align: 'center',
        render: (val: string) => <YnTag value={val} />,
      },
      {
        title: '분류·상단 고정',
        dataIndex: 'USE_CATEGORY_YN',
        key: 'USE_CATEGORY_YN',
        width: 112,
        align: 'center',
        render: (val: string) => <YnTag value={val} />,
      },
      {
        title: '게시 기간',
        dataIndex: 'USE_PERIOD_YN',
        key: 'USE_PERIOD_YN',
        width: 88,
        align: 'center',
        render: (val: string) => <YnTag value={val} />,
      },
      {
        title: '첨부',
        dataIndex: 'USE_ATTACH_YN',
        key: 'USE_ATTACH_YN',
        width: 120,
        align: 'center',
        render: (val: string, record: NwdBoard) =>
          val === 'y' ? (
            <span className="brd-attach-cap-cell">
              <YnTag value="y" />
              <span>최대 {record.ATTACH_MAX_CNT}개</span>
            </span>
          ) : (
            <YnTag value="n" />
          ),
      },
      {
        title: '게시글 수',
        key: 'postCount',
        width: 96,
        align: 'right',
        render: (_val: unknown, record: NwdBoard) =>
          fmtNumber(activePostCountMap.get(record.BOARD_ID) ?? 0),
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
        render: (val: string) => fmtDateTime(val),
      },
    ],
    [activePostCountMap]
  );

  return (
    <PagePanel title="게시판 관리">
      <SearchBar>
        <SearchItem label="사용여부">
          <YnSelect value={useYn} onChange={setUseYn} />
        </SearchItem>
        <SearchItem label="게시판명">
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

      <DataTable<NwdBoard>
        columns={columns}
        rows={filteredRows}
        rowKey="BOARD_ID"
        numbered
        onRowClick={(record) => onSelect(record.BOARD_ID)}
      />
    </PagePanel>
  );
}
