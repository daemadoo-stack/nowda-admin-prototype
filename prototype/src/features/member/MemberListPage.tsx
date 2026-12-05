import { Select, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { DataTable, sortRowsBy, type DataTableSort } from '../../components/DataTable';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { ExcelButton, type ExcelColumn } from '../../components/ExcelButton';
import { KeywordSearch, type KeywordFieldOption } from '../../components/KeywordSearch';
import { MaskedName } from '../../components/MaskedName';
import { PagePanel } from '../../components/PagePanel';
import { SearchBar, SearchItem } from '../../components/SearchBar';
import { YnTag } from '../../components/YnTag';
import { useDb } from '../../data/db';
import type { VjDgtRgdId } from '../../data/types';
import {
  buildConditions,
  digitsOnly,
  formatDateRangeCondition,
  includesText,
  inDateRange,
  maskPhoneQuery,
  type DateRange,
} from '../../lib/filters';
import { fmtNumber, fmtPoint } from '../../lib/format';
import { maskName } from '../../lib/masking';
import { isWithdrawn, memberCells, WITHDRAWN_NAME } from '../../lib/memberDisplay';

type FrgnFilter = 'all' | 'N' | 'Y';
type MarketingFilter = 'all' | 'Y' | 'N' | 'none';
type MemberStatusFilter = 'all' | 'active' | 'withdrawn';
type MemberKeywordField = 'name' | 'mobile' | 'id';

const FRGN_OPTIONS: Array<{ value: FrgnFilter; label: string }> = [
  { value: 'all', label: '전체' },
  { value: 'N', label: '내국인' },
  { value: 'Y', label: '외국인' },
];

const MARKETING_OPTIONS: Array<{ value: MarketingFilter; label: string }> = [
  { value: 'all', label: '전체' },
  { value: 'Y', label: '동의(Y)' },
  { value: 'N', label: '미동의(N)' },
  { value: 'none', label: '미응답' },
];

const MEMBER_STATUS_OPTIONS: Array<{ value: MemberStatusFilter; label: string }> = [
  { value: 'all', label: '전체' },
  { value: 'active', label: '정상' },
  { value: 'withdrawn', label: '탈퇴' },
];

const WITHDRAWN_TOTAL_HINT =
  "총 건수에는 탈퇴 회원이 포함됩니다. 보유 회원 수는 '회원 상태: 정상'으로 보세요.";

const KEYWORD_FIELDS: KeywordFieldOption[] = [
  { value: 'name', label: '이름' },
  { value: 'mobile', label: '연락처' },
  { value: 'id', label: '회원키' },
];

const DEFAULT_SORT: DataTableSort = {
  columnKey: 'CREATED',
  order: 'descend',
};

/**
 * MEM-01 발급 회원 관리 (기획서 6.4절, mem.html MEM-01, T22)
 */
export function MemberListPage() {
  const members = useDb((s) => s.tables.VJ_DGT_RGD_ID);
  const codes = useDb((s) => s.tables.NWD_CODE);

  const [dateRange, setDateRange] = useState<DateRange>([null, null]);
  const [frgnFilter, setFrgnFilter] = useState<FrgnFilter>('all');
  const [marketingFilter, setMarketingFilter] = useState<MarketingFilter>('all');
  const [statusFilter, setStatusFilter] = useState<MemberStatusFilter>('all');
  const [keyword, setKeyword] = useState<{ field: MemberKeywordField; text: string }>({
    field: 'name',
    text: '',
  });
  const [keywordError, setKeywordError] = useState<string | null>(null);
  const [sortState, setSortState] = useState<DataTableSort | null>(DEFAULT_SORT);

  const handleKeywordSearch = (field: string, text: string) => {
    const typedField = field as MemberKeywordField;
    const trimmed = text.trim();

    // Q-MEM-02: 연락처 검색어에 숫자가 하나도 없으면 검색하지 않고 안내 문구 표시
    if (typedField === 'mobile' && trimmed !== '') {
      if (digitsOnly(trimmed).length === 0) {
        setKeywordError('연락처는 숫자로 입력하세요.');
        return;
      }
    }

    setKeywordError(null);
    setKeyword({ field: typedField, text });
  };

  const handleKeywordInputChange = () => {
    if (keywordError) {
      setKeywordError(null);
    }
  };

  const filteredRows = useMemo(() => {
    const kwText = keyword.text.trim();
    const kwDigits = keyword.field === 'mobile' ? digitsOnly(kwText) : '';

    return members.filter((m) => {
      if (!inDateRange(m.CREATED, dateRange)) return false;

      if (frgnFilter === 'N' && m.FRGN_YN !== 'N') return false;
      if (frgnFilter === 'Y' && m.FRGN_YN !== 'Y') return false;

      if (marketingFilter === 'Y' && m.MARKETING_AGREE !== 'Y') return false;
      if (marketingFilter === 'N' && m.MARKETING_AGREE !== 'N') return false;
      if (marketingFilter === 'none' && m.MARKETING_AGREE != null) return false;

      if (statusFilter === 'active' && isWithdrawn(m)) return false;
      if (statusFilter === 'withdrawn' && !isWithdrawn(m)) return false;

      if (kwText) {
        if (keyword.field === 'name') {
          if (!includesText(m.NAME, kwText)) return false;
        } else if (keyword.field === 'mobile') {
          if (!digitsOnly(m.MOBILE).includes(kwDigits)) return false;
        } else if (keyword.field === 'id') {
          // Q-MEM-01: MEM-01 회원키는 R-05 예외로 포함 검색
          if (!includesText(m.ID, kwText)) return false;
        }
      }

      return true;
    });
  }, [members, dateRange, frgnFilter, marketingFilter, statusFilter, keyword]);

  const routeMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of codes) {
      if (c.GROUP_ID === 'hasRouteParam') {
        map.set(c.CODE, c.CODE_NAME);
      }
    }
    return map;
  }, [codes]);

  const columns: ColumnsType<VjDgtRgdId> = useMemo(
    () => [
      {
        title: '이름',
        dataIndex: 'NAME',
        key: 'NAME',
        width: 110,
        align: 'center',
        render: (_val: string, record: VjDgtRgdId) => (
          <MaskedName
            name={record.NAME}
            memberId={record.ID}
            withdrawn={isWithdrawn(record)}
          />
        ),
      },
      {
        title: '생년',
        dataIndex: 'BIRTHYEAR',
        key: 'BIRTHYEAR',
        width: 72,
        align: 'center',
        render: (_val: string, record: VjDgtRgdId) => memberCells(record).birthyear,
      },
      {
        title: '성별',
        dataIndex: 'GENDER',
        key: 'GENDER',
        width: 64,
        align: 'center',
        render: (_val: VjDgtRgdId['GENDER'], record: VjDgtRgdId) =>
          memberCells(record).gender,
      },
      {
        title: '연락처',
        dataIndex: 'MOBILE',
        key: 'MOBILE',
        width: 128,
        align: 'center',
        render: (_val: string, record: VjDgtRgdId) => memberCells(record).mobile,
      },
      {
        title: '국가',
        dataIndex: 'NATION',
        key: 'NATION',
        width: 100,
        align: 'center',
        render: (_val: string | null, record: VjDgtRgdId) => memberCells(record).nation,
      },
      {
        title: '지역',
        dataIndex: 'REGION',
        key: 'REGION',
        width: 76,
        align: 'center',
        render: (_val: string, record: VjDgtRgdId) => memberCells(record).region,
      },
      {
        title: '레벨',
        dataIndex: 'LVL',
        key: 'LVL',
        width: 64,
        align: 'center',
      },
      {
        title: '유입경로',
        dataIndex: 'HAS_ROUTE_PARAM',
        key: 'HAS_ROUTE_PARAM',
        width: 108,
        align: 'center',
        render: (val: string | null) => (val ? (routeMap.get(val) ?? val) : '-'),
      },
      {
        title: '인증회차',
        dataIndex: 'VERIFYCNT',
        key: 'VERIFYCNT',
        width: 82,
        align: 'center',
        render: (val: number) => fmtNumber(val),
      },
      {
        title: '제주사랑포인트',
        dataIndex: 'JEJULOVEPOINT',
        key: 'JEJULOVEPOINT',
        width: 112,
        align: 'right',
        render: (val: number) => fmtPoint(val),
      },
      {
        title: '마케팅 동의',
        dataIndex: 'MARKETING_AGREE',
        key: 'MARKETING_AGREE',
        width: 90,
        align: 'center',
        render: (_val: string | null, record: VjDgtRgdId) => (
          <YnTag value={isWithdrawn(record) ? null : record.MARKETING_AGREE} />
        ),
      },
      {
        title: '마케팅 동의 변경일',
        dataIndex: 'MARKETING_AGREED_AT',
        key: 'MARKETING_AGREED_AT',
        width: 138,
        align: 'center',
        render: (_val: string | null, record: VjDgtRgdId) =>
          memberCells(record).marketingAgreedAt,
      },
      {
        title: '등록일자',
        dataIndex: 'CREATED',
        key: 'CREATED',
        width: 138,
        align: 'center',
        sorter: (a: VjDgtRgdId, b: VjDgtRgdId) => a.CREATED.localeCompare(b.CREATED),
        render: (_val: string, record: VjDgtRgdId) => memberCells(record).createdAt,
      },
      {
        title: '상태',
        key: 'STATUS',
        width: 72,
        align: 'center',
        render: (_val: unknown, record: VjDgtRgdId) =>
          isWithdrawn(record) ? (
            <Tag color="default" style={{ marginInlineEnd: 0 }}>
              탈퇴
            </Tag>
          ) : (
            '정상'
          ),
      },
      {
        title: '탈퇴일시',
        dataIndex: 'WITHDRAWN_AT',
        key: 'WITHDRAWN_AT',
        width: 138,
        align: 'center',
        render: (_val: string | null, record: VjDgtRgdId) =>
          memberCells(record).withdrawnAt,
      },
      {
        title: '회원키',
        dataIndex: 'ID',
        key: 'ID',
        width: 265,
        render: (val: string) => <span className="mono-text">{val}</span>,
      },
    ],
    [routeMap]
  );

  // DataTable과 동일한 columns sorter로 전체 행을 정렬해 엑셀 행 순서 일치
  const exportRows = useMemo(
    () => sortRowsBy(filteredRows, columns, sortState),
    [filteredRows, columns, sortState]
  );

  const excelColumns: ExcelColumn<VjDgtRgdId>[] = useMemo(
    () => [
      { header: '번호', value: (_row, index) => exportRows.length - index },
      { header: '이름', value: (row) => memberCells(row).name },
      { header: '생년', value: (row) => memberCells(row).birthyear },
      { header: '성별', value: (row) => memberCells(row).gender },
      { header: '연락처', value: (row) => memberCells(row).mobile },
      { header: '국가', value: (row) => memberCells(row).nation },
      { header: '지역', value: (row) => memberCells(row).region },
      { header: '레벨', value: (row) => row.LVL },
      {
        header: '유입경로',
        value: (row) =>
          row.HAS_ROUTE_PARAM
            ? (routeMap.get(row.HAS_ROUTE_PARAM) ?? row.HAS_ROUTE_PARAM)
            : '-',
      },
      { header: '인증회차', value: (row) => row.VERIFYCNT },
      { header: '제주사랑포인트', value: (row) => row.JEJULOVEPOINT },
      { header: '마케팅 동의', value: (row) => memberCells(row).marketingAgree },
      {
        header: '마케팅 동의 변경일',
        value: (row) => memberCells(row).marketingAgreedAt,
      },
      { header: '등록일자', value: (row) => memberCells(row).createdAt },
      { header: '상태', value: (row) => memberCells(row).status },
      { header: '탈퇴일시', value: (row) => memberCells(row).withdrawnAt },
      { header: '회원키', value: (row) => row.ID },
    ],
    [routeMap, exportRows.length]
  );

  const conditions = useMemo(() => {
    const frgnLabel =
      frgnFilter === 'N' ? '내국인' : frgnFilter === 'Y' ? '외국인' : null;
    const marketingLabel =
      marketingFilter === 'Y'
        ? '동의(Y)'
        : marketingFilter === 'N'
          ? '미동의(N)'
          : marketingFilter === 'none'
            ? '미응답'
            : null;
    const statusLabel =
      statusFilter === 'active'
        ? '정상'
        : statusFilter === 'withdrawn'
          ? '탈퇴'
          : null;

    const pairs: Array<[string, string | null]> = [
      ['등록일', formatDateRangeCondition(dateRange)],
      ['회원 구분', frgnLabel],
      ['마케팅 동의', marketingLabel],
      ['회원 상태', statusLabel],
    ];

    const trimmedKw = keyword.text.trim();
    if (trimmedKw) {
      if (keyword.field === 'name') {
        // Q-SYS-14: 개인정보 다운로드 이력 CONDITIONS의 이름은 마스킹 저장('탈퇴회원'은 제외)
        pairs.push([
          '이름',
          trimmedKw === WITHDRAWN_NAME ? WITHDRAWN_NAME : maskName(trimmedKw),
        ]);
      } else if (keyword.field === 'mobile') {
        // Q-SYS-14: 전체 연락처는 마스킹, 일부 숫자는 숫자만 유지
        pairs.push(['연락처', maskPhoneQuery(trimmedKw)]);
      } else if (keyword.field === 'id') {
        pairs.push(['회원키', trimmedKw]);
      }
    }

    return buildConditions(pairs);
  }, [dateRange, frgnFilter, marketingFilter, statusFilter, keyword]);

  return (
    <PagePanel title="발급 회원 관리" privacy>
      <SearchBar>
        <SearchItem label="등록일">
          <DateRangeFilter value={dateRange} onChange={setDateRange} />
        </SearchItem>
        <SearchItem label="회원 구분">
          <Select<FrgnFilter>
            aria-label="회원 구분"
            value={frgnFilter}
            options={FRGN_OPTIONS}
            onChange={setFrgnFilter}
            style={{ width: 96 }}
          />
        </SearchItem>
        <SearchItem label="마케팅 동의">
          <Select<MarketingFilter>
            aria-label="마케팅 동의"
            value={marketingFilter}
            options={MARKETING_OPTIONS}
            onChange={setMarketingFilter}
            style={{ width: 106 }}
          />
        </SearchItem>
        <SearchItem label="회원 상태">
          <Select<MemberStatusFilter>
            aria-label="회원 상태"
            value={statusFilter}
            options={MEMBER_STATUS_OPTIONS}
            onChange={setStatusFilter}
            style={{ width: 92 }}
          />
        </SearchItem>
        <SearchItem>
          <KeywordSearch
            fields={KEYWORD_FIELDS}
            onSearch={handleKeywordSearch}
            error={keywordError}
            onInputChange={handleKeywordInputChange}
          />
        </SearchItem>
      </SearchBar>

      <div className="list-action-bar">
        <ExcelButton
          fileBaseName="발급회원"
          columns={excelColumns}
          rows={exportRows}
          conditions={conditions}
        />
      </div>

      <DataTable<VjDgtRgdId>
        columns={columns}
        rows={filteredRows}
        rowKey="ID"
        numbered
        totalHint={statusFilter === 'all' ? WITHDRAWN_TOTAL_HINT : undefined}
        defaultSort={DEFAULT_SORT}
        onSortChange={setSortState}
      />
    </PagePanel>
  );
}
