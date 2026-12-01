import { Button, Select } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { useEffect, useMemo, useState } from 'react';
import { usePerm } from '../../app/permission';
import { DataTable } from '../../components/DataTable';
import { KeywordSearch, type KeywordFieldOption } from '../../components/KeywordSearch';
import { PagePanel } from '../../components/PagePanel';
import { SearchBar, SearchItem } from '../../components/SearchBar';
import { YnSelect, type YnSelectValue } from '../../components/YnSelect';
import { YnTag } from '../../components/YnTag';
import { useDb } from '../../data/db';
import { eventStatus, type EventStatus } from '../../data/selectors';
import type { DetailType, VjDgtEvent } from '../../data/types';
import { includesText } from '../../lib/filters';
import { fmtDateTime, fmtPeriod } from '../../lib/format';
import { compareEventsForDisplay, EventSortModal } from './EventSortModal';

type DetailTypeFilter = 'all' | DetailType;
type EventStatusFilter = 'all' | EventStatus;

const DETAIL_TYPE_OPTIONS: Array<{ value: DetailTypeFilter; label: string }> = [
  { value: 'all', label: '전체' },
  { value: 'content', label: '본문 게시' },
  { value: 'external', label: '외부 URL' },
];

const STATUS_OPTIONS: Array<{ value: EventStatusFilter; label: string }> = [
  { value: 'all', label: '전체' },
  { value: 'scheduled', label: '예정' },
  { value: 'ongoing', label: '진행중' },
  { value: 'ended', label: '종료' },
];

const KEYWORD_FIELDS: KeywordFieldOption[] = [
  { value: 'titleKr', label: '이벤트 제목(국문)' },
];

export type EventListProps = {
  onCreate: () => void;
  onSelect: (eventId: string) => void;
};

/**
 * EVT-01 나우다 이벤트 목록 (기획서 6.3절, main-evt.html EVT-01)
 */
export function EventList({ onCreate, onSelect }: EventListProps) {
  const perm = usePerm();
  const events = useDb((s) => s.tables.VJ_DGT_EVENT);

  const [detailType, setDetailType] = useState<DetailTypeFilter>('all');
  const [useYn, setUseYn] = useState<YnSelectValue>('all');
  const [keyword, setKeyword] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<EventStatusFilter>('all');
  const [sortModalOpen, setSortModalOpen] = useState<boolean>(false);

  // 수정 권한이 사라지면 순서 변경 팝업을 닫음
  useEffect(() => {
    if (!perm.update && sortModalOpen) {
      setSortModalOpen(false);
    }
  }, [perm.update, sortModalOpen]);

  const filteredRows = useMemo(() => {
    const todayYmd = dayjs().format('YYYYMMDD');

    return events
      .filter((event) => {
        if (detailType !== 'all' && event.DETAIL_TYPE !== detailType) return false;
        if (useYn !== 'all' && event.USEYN !== useYn) return false;
        if (!includesText(event.TITLE_KR, keyword)) return false;
        if (statusFilter !== 'all' && eventStatus(event, todayYmd) !== statusFilter) {
          return false;
        }
        return true;
      })
      .sort(compareEventsForDisplay);
  }, [events, detailType, useYn, keyword, statusFilter]);

  const columns: ColumnsType<VjDgtEvent> = useMemo(
    () => [
      {
        title: '제목',
        dataIndex: 'TITLE_KR',
        key: 'TITLE_KR',
        align: 'left',
      },
      {
        title: '기간',
        key: 'period',
        width: 210,
        align: 'center',
        render: (_val, record) => fmtPeriod(record.STDAY, record.FNSDAY),
      },
      {
        title: '상세 진입 방식',
        dataIndex: 'DETAIL_TYPE',
        key: 'DETAIL_TYPE',
        width: 130,
        align: 'center',
        render: (val: DetailType) => (val === 'external' ? '외부 URL' : '본문 게시'),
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
        title: '등록일시',
        dataIndex: 'CREATED',
        key: 'CREATED',
        width: 160,
        align: 'center',
        render: (val: string) => fmtDateTime(val),
      },
    ],
    []
  );

  return (
    <PagePanel title="나우다 이벤트 관리">
      <SearchBar>
        <SearchItem label="상세 진입 방식">
          <Select<DetailTypeFilter>
            aria-label="상세 진입 방식"
            value={detailType}
            options={DETAIL_TYPE_OPTIONS}
            onChange={setDetailType}
            style={{ width: 112 }}
          />
        </SearchItem>

        <SearchItem label="사용여부">
          <YnSelect value={useYn} onChange={setUseYn} />
        </SearchItem>

        <SearchItem label="이벤트 제목(국문)">
          <KeywordSearch
            fields={KEYWORD_FIELDS}
            onSearch={(_field, text) => setKeyword(text)}
          />
        </SearchItem>

        <SearchItem label="진행상태">
          <Select<EventStatusFilter>
            aria-label="진행상태"
            value={statusFilter}
            options={STATUS_OPTIONS}
            onChange={setStatusFilter}
            style={{ width: 96 }}
          />
        </SearchItem>
      </SearchBar>

      <div className="list-action-bar">
        {perm.update && (
          <>
            <Button onClick={() => setSortModalOpen(true)}>순서 변경</Button>
            <Button type="primary" onClick={onCreate}>
              등록
            </Button>
          </>
        )}
      </div>

      <DataTable<VjDgtEvent>
        columns={columns}
        rows={filteredRows}
        rowKey="EVENTID"
        numbered
        onRowClick={(record) => onSelect(record.EVENTID)}
      />

      <EventSortModal open={sortModalOpen} onClose={() => setSortModalOpen(false)} />
    </PagePanel>
  );
}
