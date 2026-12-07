import { Select, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { DataTable } from '../../../components/DataTable';
import { DateRangeFilter } from '../../../components/DateRangeFilter';
import { PagePanel } from '../../../components/PagePanel';
import { SearchBar, SearchItem } from '../../../components/SearchBar';
import { useDb } from '../../../data/db';
import type { NwdPrivacyLog, PrivacyReason } from '../../../data/types';
import { inDateRange, type DateRange } from '../../../lib/filters';
import { fmtDateTime, fmtNumber } from '../../../lib/format';

const SCREEN_LABEL_MAP: Record<string, string> = {
  'MEM-01': 'MEM-01 발급 회원 관리',
  'MEM-02': 'MEM-02 회원 인증 관리',
  'MEM-04': 'MEM-04 포인트 부여내역',
  'PTN-05': 'PTN-05 업체 제공 코드 관리',
  'BDG-03': 'BDG-03 배지 획득 통계',
};

const SCREEN_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'all', label: '전체' },
  { value: 'MEM-01', label: 'MEM-01 발급 회원 관리' },
  { value: 'MEM-02', label: 'MEM-02 회원 인증 관리' },
  { value: 'MEM-04', label: 'MEM-04 포인트 부여내역' },
  { value: 'PTN-05', label: 'PTN-05 업체 제공 코드 관리' },
  { value: 'BDG-03', label: 'BDG-03 배지 획득 통계' },
];

const REASON_OPTIONS: Array<{ value: 'all' | PrivacyReason; label: string }> = [
  { value: 'all', label: '전체' },
  { value: '상품 발송', label: '상품 발송' },
  { value: '민원 처리', label: '민원 처리' },
  { value: '운영 통계 작성', label: '운영 통계 작성' },
  { value: '기타', label: '기타' },
];

/**
 * SYS-06 개인정보 다운로드 이력 (기획서 6.14절, sys.html SYS-06)
 * - 조회 전용 (수정·삭제·엑셀 버튼 없음)
 */
export function PrivacyLogPage() {
  const logs = useDb((s) => s.tables.NWD_PRIVACY_LOG);
  const admins = useDb((s) => s.tables.NWD_ADMIN);

  const [dateRange, setDateRange] = useState<DateRange>([null, null]);
  const [adminFilter, setAdminFilter] = useState<string>('all');
  const [screenFilter, setScreenFilter] = useState<string>('all');
  const [reasonFilter, setReasonFilter] = useState<'all' | PrivacyReason>('all');

  // Q-SYS-13: 사용 중지 관리자도 포함하고 뒤에 '(중지)' 표기
  const adminOptions = useMemo(
    () => [
      { value: 'all', label: '전체' },
      ...admins.map((a) => ({
        value: a.ADMIN_ID,
        label:
          a.USEYN === 'y'
            ? `${a.ADMIN_NAME}(${a.ADMIN_ID})`
            : `${a.ADMIN_NAME}(${a.ADMIN_ID})(중지)`,
      })),
    ],
    [admins]
  );

  // 목록 표시용 관리자 '이름(아이디)' 맵 (관리자 이름은 마스킹하지 않음)
  const adminDisplayMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of admins) {
      map.set(a.ADMIN_ID, `${a.ADMIN_NAME}(${a.ADMIN_ID})`);
    }
    return map;
  }, [admins]);

  // 정렬: CREATED 내림차순 고정 (동일 시각 시 나중에 쌓인 이력이 위로)
  const filteredRows = useMemo(() => {
    return logs
      .map((log, index) => ({ log, index }))
      .filter(({ log }) => {
        if (!inDateRange(log.CREATED, dateRange)) return false;
        if (adminFilter !== 'all' && log.ADMIN_ID !== adminFilter) return false;
        if (screenFilter !== 'all' && log.SCREEN_ID !== screenFilter) return false;
        if (reasonFilter !== 'all' && log.REASON !== reasonFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const diff = b.log.CREATED.localeCompare(a.log.CREATED);
        if (diff !== 0) return diff;
        return b.index - a.index;
      })
      .map((x) => x.log);
  }, [logs, dateRange, adminFilter, screenFilter, reasonFilter]);

  const columns: ColumnsType<NwdPrivacyLog> = useMemo(
    () => [
      {
        title: '다운로드 일시',
        dataIndex: 'CREATED',
        key: 'CREATED',
        width: 126,
        align: 'center',
        render: (val: string) => fmtDateTime(val),
      },
      {
        title: '관리자',
        dataIndex: 'ADMIN_ID',
        key: 'ADMIN_ID',
        width: 140,
        align: 'center',
        render: (val: string) => adminDisplayMap.get(val) ?? val,
      },
      {
        title: '화면',
        dataIndex: 'SCREEN_ID',
        key: 'SCREEN_ID',
        width: 170,
        align: 'left',
        render: (val: string) => SCREEN_LABEL_MAP[val] ?? val,
      },
      {
        title: '사유',
        dataIndex: 'REASON',
        key: 'REASON',
        width: 92,
        align: 'center',
      },
      {
        title: '상세 사유',
        dataIndex: 'REASON_DETAIL',
        key: 'REASON_DETAIL',
        width: 120,
        align: 'left',
        render: (val: string | null) =>
          val && val.trim() ? (
            <span className="privacy-log-detail">{val}</span>
          ) : (
            '-'
          ),
      },
      {
        title: '건수',
        dataIndex: 'ROW_COUNT',
        key: 'ROW_COUNT',
        width: 58,
        align: 'right',
        render: (val: number) => fmtNumber(val),
      },
      {
        title: '검색 조건',
        dataIndex: 'CONDITIONS',
        key: 'CONDITIONS',
        ellipsis: { showTitle: false },
        align: 'left',
        render: (val: string) => {
          const text = val?.trim() ?? '';
          if (!text) return '조건 없음';
          return (
            <Typography.Text
              ellipsis={{ tooltip: text }}
              className="privacy-log-conditions"
              style={{ maxWidth: '100%' }}
            >
              {text}
            </Typography.Text>
          );
        },
      },
    ],
    [adminDisplayMap]
  );

  return (
    <PagePanel title="개인정보 다운로드 이력">
      <SearchBar>
        <SearchItem label="다운로드 일시">
          <DateRangeFilter value={dateRange} onChange={setDateRange} />
        </SearchItem>
        <SearchItem label="관리자">
          <Select
            aria-label="관리자"
            value={adminFilter}
            options={adminOptions}
            onChange={setAdminFilter}
            style={{ width: 190 }}
          />
        </SearchItem>
        <SearchItem label="화면">
          <Select
            aria-label="화면"
            value={screenFilter}
            options={SCREEN_OPTIONS}
            onChange={setScreenFilter}
            style={{ width: 210 }}
          />
        </SearchItem>
        <SearchItem label="사유">
          <Select
            aria-label="사유"
            value={reasonFilter}
            options={REASON_OPTIONS}
            onChange={setReasonFilter}
            style={{ width: 140 }}
          />
        </SearchItem>
      </SearchBar>

      <DataTable<NwdPrivacyLog>
        columns={columns}
        rows={filteredRows}
        rowKey="LOGID"
        numbered
        scrollX="100%"
      />
    </PagePanel>
  );
}
