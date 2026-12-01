import { Button, Select, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useState } from 'react';
import { usePerm } from '../../app/permission';
import { useTabsStore } from '../../app/tabsStore';
import { DataTable } from '../../components/DataTable';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { KeywordSearch, type KeywordFieldOption } from '../../components/KeywordSearch';
import { PagePanel } from '../../components/PagePanel';
import { SearchBar, SearchItem } from '../../components/SearchBar';
import { useDb } from '../../data/db';
import {
  adminName,
  boardCategories,
  boardCategoryName,
  formatPostPeriod,
  POST_STATUS_LABELS,
  postLangsShown,
  postStatus,
} from '../../data/selectors';
import type { NwdBoard, NwdBoardPost, PostStatus } from '../../data/types';
import { includesText, inDateRange, type DateRange } from '../../lib/filters';
import { fmtDateTime, fmtNumber } from '../../lib/format';

const KEYWORD_FIELDS: KeywordFieldOption[] = [{ value: 'title', label: '제목(국문)' }];

type StatusFilterValue = 'all' | PostStatus;

export type PostListProps = {
  board: NwdBoard;
  refreshTick: number;
  onCreate: () => void;
  onSelect: (postId: string) => void;
};

function renderPostStatusTag(status: PostStatus) {
  const label = POST_STATUS_LABELS[status];
  if (status === 'published') {
    return (
      <Tag color="blue" className="brd-status-tag brd-status-published">
        {label}
      </Tag>
    );
  }
  if (status === 'scheduled') {
    return <Tag className="brd-status-tag brd-status-scheduled">{label}</Tag>;
  }
  return <Tag className="brd-status-tag brd-status-gray">{label}</Tag>;
}

/**
 * BRD-03 게시글 목록 (기획서 6.18절, brd.html BRD-03)
 * - 게시판 설정 4가지에 따라 검색 조건과 열이 즉시 바뀐다.
 */
export function PostList({ board, refreshTick, onCreate, onSelect }: PostListProps) {
  const perm = usePerm();
  const activeTab = useTabsStore((s) => s.activeTab);
  const tables = useDb((s) => s.tables);

  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>('all');
  const [dateRange, setDateRange] = useState<DateRange>([null, null]);
  const [keyword, setKeyword] = useState('');

  const useMultilang = board.USE_MULTILANG_YN === 'y';
  const useCategory = board.USE_CATEGORY_YN === 'y';
  const usePeriod = board.USE_PERIOD_YN === 'y';
  const useAttach = board.USE_ATTACH_YN === 'y';

  // 설정 변경으로 숨겨진 조건은 필터를 전체로 보정
  useEffect(() => {
    if (!useCategory && categoryFilter !== 'all') {
      setCategoryFilter('all');
    }
  }, [useCategory, categoryFilter]);

  useEffect(() => {
    if (!usePeriod && (statusFilter === 'scheduled' || statusFilter === 'ended')) {
      setStatusFilter('all');
    }
  }, [usePeriod, statusFilter]);

  const categories = useMemo(
    () => boardCategories(tables, board.BOARD_ID),
    [tables, board.BOARD_ID]
  );

  const categoryOptions = useMemo(
    () => [
      { value: 'all', label: '전체' },
      ...categories.map((c) => ({
        value: c.CATEGORY_ID,
        label:
          c.USEYN === 'y'
            ? c.CATEGORY_NAME_KR
            : `${c.CATEGORY_NAME_KR} (사용 안 함)`,
      })),
    ],
    [categories]
  );

  const statusOptions = useMemo(() => {
    const opts: Array<{ value: StatusFilterValue; label: string }> = [
      { value: 'all', label: '전체' },
      { value: 'published', label: POST_STATUS_LABELS.published },
    ];
    if (usePeriod) {
      opts.push(
        { value: 'scheduled', label: POST_STATUS_LABELS.scheduled },
        { value: 'ended', label: POST_STATUS_LABELS.ended }
      );
    }
    opts.push({ value: 'unpublished', label: POST_STATUS_LABELS.unpublished });
    return opts;
  }, [usePeriod]);

  // 게시글별 사용 중 첨부 개수 맵
  const activeAttachCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const att of tables.NWD_BOARD_ATTACH) {
      if (att.USEYN !== 'y') continue;
      map.set(att.POSTID, (map.get(att.POSTID) ?? 0) + 1);
    }
    return map;
  }, [tables.NWD_BOARD_ATTACH]);

  // 열 때마다 지금(분 단위) 기준 계산
  const now = useMemo(() => {
    void refreshTick;
    void activeTab;
    return new Date();
  }, [refreshTick, activeTab, tables.NWD_BOARD_POST, board.USE_PERIOD_YN]);

  const isPinnedPost = (post: NwdBoardPost): boolean =>
    useCategory && post.USEYN === 'y' && post.PIN_YN === 'y';

  const { sortedRows, rowNumberMap, statusMap } = useMemo(() => {
    const stMap = new Map<string, PostStatus>();
    const effStatus: StatusFilterValue =
      !usePeriod && (statusFilter === 'scheduled' || statusFilter === 'ended')
        ? 'all'
        : statusFilter;

    const filtered = tables.NWD_BOARD_POST.filter((post) => {
      if (post.BOARD_ID !== board.BOARD_ID) return false;
      if (useCategory && categoryFilter !== 'all' && post.CATEGORY_ID !== categoryFilter) {
        return false;
      }
      const st = postStatus(post, board, now);
      stMap.set(post.POSTID, st);
      if (effStatus !== 'all' && st !== effStatus) {
        return false;
      }
      if ((dateRange[0] || dateRange[1]) && !inDateRange(post.CREATED, dateRange)) {
        return false;
      }
      if (keyword.trim() && !includesText(post.TITLE_KR, keyword)) {
        return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      if (useCategory) {
        const pinA = a.USEYN === 'y' && a.PIN_YN === 'y' ? 0 : 1;
        const pinB = b.USEYN === 'y' && b.PIN_YN === 'y' ? 0 : 1;
        if (pinA !== pinB) return pinA - pinB;
      }
      if (a.CREATED !== b.CREATED) {
        return b.CREATED.localeCompare(a.CREATED);
      }
      return b.POSTID.localeCompare(a.POSTID);
    });

    // 번호(A-07): 고정 글은 '고정' 태그, 나머지는 고정 글을 뺀 결과 건수부터 내림차순
    const numMap = new Map<string, number | 'pinned'>();
    const nonPinnedTotal = sorted.reduce(
      (acc, p) => acc + (useCategory && p.USEYN === 'y' && p.PIN_YN === 'y' ? 0 : 1),
      0
    );
    let nonPinnedIdx = 0;
    for (const p of sorted) {
      if (useCategory && p.USEYN === 'y' && p.PIN_YN === 'y') {
        numMap.set(p.POSTID, 'pinned');
      } else {
        numMap.set(p.POSTID, nonPinnedTotal - nonPinnedIdx);
        nonPinnedIdx += 1;
      }
    }

    return { sortedRows: sorted, rowNumberMap: numMap, statusMap: stMap };
  }, [
    tables.NWD_BOARD_POST,
    board,
    useCategory,
    usePeriod,
    categoryFilter,
    statusFilter,
    dateRange,
    keyword,
    now,
  ]);

  const columns: ColumnsType<NwdBoardPost> = useMemo(() => {
    const cols: ColumnsType<NwdBoardPost> = [
      {
        title: '번호',
        key: '__num',
        width: 72,
        align: 'center',
        render: (_val: unknown, record: NwdBoardPost) => {
          const val = rowNumberMap.get(record.POSTID);
          if (val === 'pinned') {
            return (
              <Tag color="blue" style={{ marginInlineEnd: 0 }}>
                고정
              </Tag>
            );
          }
          return typeof val === 'number' ? fmtNumber(val) : '-';
        },
      },
    ];

    if (useCategory) {
      cols.push({
        title: '분류',
        dataIndex: 'CATEGORY_ID',
        key: 'CATEGORY_ID',
        width: 100,
        align: 'center',
        render: (catId: string | null) => boardCategoryName(tables, catId),
      });
    }

    cols.push({
      title: '제목',
      dataIndex: 'TITLE_KR',
      key: 'TITLE_KR',
      align: 'left',
      render: (title: string, record: NwdBoardPost) => {
        const attachCnt = useAttach ? (activeAttachCountMap.get(record.POSTID) ?? 0) : 0;
        return (
          <span className="brd-post-title-cell">
            <span>{title}</span>
            {attachCnt > 0 && (
              <span className="brd-post-attach-tag">첨부 {attachCnt}</span>
            )}
          </span>
        );
      },
    });

    if (useMultilang) {
      cols.push({
        title: '언어별 노출',
        key: 'langsShown',
        width: 170,
        align: 'center',
        render: (_val: unknown, record: NwdBoardPost) => postLangsShown(record),
      });
    }

    if (usePeriod) {
      cols.push({
        title: '게시 기간',
        key: 'period',
        width: 240,
        align: 'center',
        render: (_val: unknown, record: NwdBoardPost) =>
          formatPostPeriod(record.POST_STDT, record.POST_FNDT),
      });
    }

    cols.push(
      {
        title: '게시 상태',
        key: 'status',
        width: 96,
        align: 'center',
        render: (_val: unknown, record: NwdBoardPost) =>
          renderPostStatusTag(statusMap.get(record.POSTID) ?? postStatus(record, board, now)),
      },
      {
        title: '등록자',
        dataIndex: 'OWNER',
        key: 'OWNER',
        width: 110,
        align: 'center',
        render: (owner: string) => adminName(tables, owner),
      },
      {
        title: '등록일시',
        dataIndex: 'CREATED',
        key: 'CREATED',
        width: 146,
        align: 'center',
        render: (created: string) => fmtDateTime(created),
      }
    );

    return cols;
  }, [
    rowNumberMap,
    useCategory,
    useAttach,
    useMultilang,
    usePeriod,
    activeAttachCountMap,
    statusMap,
    tables,
    board,
    now,
  ]);

  return (
    <PagePanel title={board.BOARD_NAME}>
      <SearchBar>
        {useCategory && (
          <SearchItem label="분류">
            <Select<string>
              aria-label="분류"
              value={categoryFilter}
              options={categoryOptions}
              onChange={setCategoryFilter}
              style={{ width: 130 }}
            />
          </SearchItem>
        )}
        <SearchItem label="게시 상태">
          <Select<StatusFilterValue>
            aria-label="게시 상태"
            value={statusFilter}
            options={statusOptions}
            onChange={setStatusFilter}
            style={{ width: 116 }}
          />
        </SearchItem>
        <SearchItem label="등록일">
          <DateRangeFilter value={dateRange} onChange={setDateRange} />
        </SearchItem>
        <SearchItem label="제목(국문)">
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

      <DataTable<NwdBoardPost>
        columns={columns}
        rows={sortedRows}
        rowKey="POSTID"
        numbered={false}
        rowClassName={(record) => (isPinnedPost(record) ? 'brd-row-pinned' : '')}
        onRowClick={(record) => onSelect(record.POSTID)}
      />
    </PagePanel>
  );
}
