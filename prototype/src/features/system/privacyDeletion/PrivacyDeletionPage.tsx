import { Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useState } from 'react';
import { DataTable } from '../../../components/DataTable';
import { DateRangeFilter } from '../../../components/DateRangeFilter';
import { ExcelButton, type ExcelColumn } from '../../../components/ExcelButton';
import { PagePanel } from '../../../components/PagePanel';
import { SearchBar, SearchItem } from '../../../components/SearchBar';
import { useDb } from '../../../data/db';
import { runDailyMemberStat } from '../../../data/queries/memberDailyStat';
import type { NwdMemberDailyStat } from '../../../data/types';
import { inDateRange, type DateRange } from '../../../lib/filters';
import { fmtDateTime, fmtNumber, ymdToDate } from '../../../lib/format';

/**
 * SYS-09 개인정보 삭제 내역(일별 회원 집계) (기획서 6.20절, sys.html SYS-09, D-23)
 * - 날짜별 숫자만 표시해 개인정보 화면이 아니다(privacy 없음, 사유 입력·다운로드 이력 없음).
 * - 조회·엑셀 전용(등록·수정·삭제 버튼 없음, 행 클릭 동작 없음).
 */
export function PrivacyDeletionPage() {
  const stats = useDb((s) => s.tables.NWD_MEMBER_DAILY_STAT);

  const [runDateRange, setRunDateRange] = useState<DateRange>([null, null]);
  const [statDateRange, setStatDateRange] = useState<DateRange>([null, null]);

  // 화면 마운트 시 빠진 날을 채우는 모의 배치 실행(안내 메시지 없음)
  useEffect(() => {
    runDailyMemberStat({ rerunYesterday: false });
  }, []);

  // 검색 조건과 무관하게 대상일자(STAT_DATE)가 가장 늦은 행
  const latestRow = useMemo<NwdMemberDailyStat | null>(() => {
    if (stats.length === 0) return null;
    let latest = stats[0];
    for (let i = 1; i < stats.length; i++) {
      if (stats[i].STAT_DATE > latest.STAT_DATE) {
        latest = stats[i];
      }
    }
    return latest;
  }, [stats]);

  // 정렬: STAT_DATE 내림차순 고정
  const filteredRows = useMemo(() => {
    return stats
      .filter((row) => {
        if (!inDateRange(row.RUN_AT, runDateRange)) return false;
        if (!inDateRange(ymdToDate(row.STAT_DATE), statDateRange)) return false;
        return true;
      })
      .sort((a, b) => b.STAT_DATE.localeCompare(a.STAT_DATE));
  }, [stats, runDateRange, statDateRange]);

  const columns: ColumnsType<NwdMemberDailyStat> = useMemo(
    () => [
      {
        title: '대상일자',
        dataIndex: 'STAT_DATE',
        key: 'STAT_DATE',
        align: 'center',
        width: 140,
        render: (val: string) => ymdToDate(val),
      },
      {
        title: '가입자 수',
        dataIndex: 'JOIN_CNT',
        key: 'JOIN_CNT',
        align: 'right',
        width: 130,
        render: (val: number) => fmtNumber(val),
      },
      {
        title: '탈퇴자 수',
        dataIndex: 'WITHDRAW_CNT',
        key: 'WITHDRAW_CNT',
        align: 'right',
        width: 130,
        render: (val: number) => fmtNumber(val),
      },
      {
        title: '총 보유수',
        dataIndex: 'TOTAL_CNT',
        key: 'TOTAL_CNT',
        align: 'right',
        width: 140,
        render: (val: number) => fmtNumber(val),
      },
      {
        title: '집계 일시',
        dataIndex: 'RUN_AT',
        key: 'RUN_AT',
        align: 'center',
        width: 180,
        render: (val: string) => fmtDateTime(val),
      },
    ],
    []
  );

  const excelColumns: ExcelColumn<NwdMemberDailyStat>[] = useMemo(
    () => [
      { header: '대상일자', value: (row) => ymdToDate(row.STAT_DATE) },
      { header: '가입자 수', value: (row) => row.JOIN_CNT },
      { header: '탈퇴자 수', value: (row) => row.WITHDRAW_CNT },
      { header: '총 보유수', value: (row) => row.TOTAL_CNT },
      { header: '집계 일시', value: (row) => fmtDateTime(row.RUN_AT) },
    ],
    []
  );

  const summaryLine = latestRow
    ? `구분: 나우다 회원정보 · 마지막 집계: 대상일자 ${ymdToDate(latestRow.STAT_DATE)} · 실행 ${fmtDateTime(latestRow.RUN_AT)}`
    : '구분: 나우다 회원정보 · 아직 집계된 날이 없습니다.';

  return (
    <PagePanel title="개인정보 삭제 내역">
      <div className="privacy-deletion-notices">
        <Typography.Text type="secondary" className="privacy-deletion-notice-line">
          매일 0시 30분에 전날 하루의 가입자 수·탈퇴자 수와 그날 끝 기준 총 보유수를 자동으로 집계합니다. 오늘 자료는 내일 0시 30분 이후에 생깁니다.
        </Typography.Text>
        <Typography.Text type="secondary" className="privacy-deletion-notice-line">
          {summaryLine}
        </Typography.Text>
      </div>

      <SearchBar>
        <SearchItem label="집계일자">
          <DateRangeFilter value={runDateRange} onChange={setRunDateRange} />
        </SearchItem>
        <SearchItem label="대상일자">
          <DateRangeFilter value={statDateRange} onChange={setStatDateRange} />
        </SearchItem>
      </SearchBar>

      <div className="list-action-bar">
        <ExcelButton<NwdMemberDailyStat>
          fileBaseName="개인정보삭제내역"
          sheetName="개인정보 삭제 내역"
          columns={excelColumns}
          rows={filteredRows}
        />
      </div>

      <DataTable<NwdMemberDailyStat>
        columns={columns}
        rows={filteredRows}
        rowKey="STAT_DATE"
        scrollX="100%"
      />
    </PagePanel>
  );
}
