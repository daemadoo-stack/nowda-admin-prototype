import { Select } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { DataTable, type DataTableSort } from '../../components/DataTable';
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
import { fmtDateTime, fmtNation, fmtNumber } from '../../lib/format';
import { maskName, maskPhone } from '../../lib/masking';

type FrgnFilter = 'all' | 'N' | 'Y';
type MarketingFilter = 'all' | 'Y' | 'N' | 'none';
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

const KEYWORD_FIELDS: KeywordFieldOption[] = [
  { value: 'name', label: '이름' },
  { value: 'mobile', label: '연락처' },
  { value: 'id', label: '회원키' },
];

/**
 * MEM-01 발급 회원 관리 (기획서 6.4절, mem.html MEM-01)
 */
export function MemberListPage() {
  const members = useDb((s) => s.tables.VJ_DGT_RGD_ID);
  const codes = useDb((s) => s.tables.NWD_CODE);

  const [dateRange, setDateRange] = useState<DateRange>([null, null]);
  const [frgnFilter, setFrgnFilter] = useState<FrgnFilter>('all');
  const [marketingFilter, setMarketingFilter] = useState<MarketingFilter>('all');
  const [keyword, setKeyword] = useState<{ field: MemberKeywordField; text: string }>({
    field: 'name',
    text: '',
  });
  const [keywordError, setKeywordError] = useState<string | null>(null);
  const [sortState, setSortState] = useState<DataTableSort | null>({
    columnKey: 'CREATED',
    order: 'descend',
  });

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
  }, [members, dateRange, frgnFilter, marketingFilter, keyword]);

  // 엑셀 다운로드 행 순서를 표 정렬 상태(등록일자 내림차순/오름차순)와 일치시킴
  const exportRows = useMemo(() => {
    const copy = [...filteredRows];
    const order = sortState?.order ?? 'descend';
    copy.sort((a, b) => {
      const diff = a.CREATED.localeCompare(b.CREATED);
      return order === 'ascend' ? diff : -diff;
    });
    return copy;
  }, [filteredRows, sortState]);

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
          <MaskedName name={record.NAME} memberId={record.ID} />
        ),
      },
      {
        title: '생년',
        dataIndex: 'BIRTHYEAR',
        key: 'BIRTHYEAR',
        width: 72,
        align: 'center',
        render: (val: string) => val || '-',
      },
      {
        title: '성별',
        dataIndex: 'GENDER',
        key: 'GENDER',
        width: 64,
        align: 'center',
        render: (val: 'M' | 'F') => (val === 'M' ? '남' : val === 'F' ? '여' : '-'),
      },
      {
        title: '연락처',
        dataIndex: 'MOBILE',
        key: 'MOBILE',
        width: 128,
        align: 'center',
        render: (val: string) => (val ? maskPhone(val) : '-'),
      },
      {
        title: '국가',
        dataIndex: 'NATION',
        key: 'NATION',
        width: 100,
        align: 'center',
        render: (_val: string | null, record: VjDgtRgdId) =>
          fmtNation(record.NATION, record.FRGN_YN === 'Y'),
      },
      {
        title: '지역',
        dataIndex: 'REGION',
        key: 'REGION',
        width: 76,
        align: 'center',
        render: (val: string) => val || '-',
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
        render: (val: number) => fmtNumber(val),
      },
      {
        title: '마케팅 동의',
        dataIndex: 'MARKETING_AGREE',
        key: 'MARKETING_AGREE',
        width: 90,
        align: 'center',
        render: (val: string | null) => <YnTag value={val} />,
      },
      {
        title: '마케팅 동의 변경일',
        dataIndex: 'MARKETING_AGREED_AT',
        key: 'MARKETING_AGREED_AT',
        width: 138,
        align: 'center',
        render: (val: string | null) => fmtDateTime(val),
      },
      {
        title: '등록일자',
        dataIndex: 'CREATED',
        key: 'CREATED',
        width: 138,
        align: 'center',
        sorter: (a: VjDgtRgdId, b: VjDgtRgdId) => a.CREATED.localeCompare(b.CREATED),
        render: (val: string) => fmtDateTime(val),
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

  const excelColumns: ExcelColumn<VjDgtRgdId>[] = useMemo(
    () => [
      { header: '번호', value: (_row, index) => exportRows.length - index },
      { header: '이름', value: (row) => maskName(row.NAME) || '-' },
      { header: '생년', value: (row) => row.BIRTHYEAR || '-' },
      {
        header: '성별',
        value: (row) => (row.GENDER === 'M' ? '남' : row.GENDER === 'F' ? '여' : '-'),
      },
      { header: '연락처', value: (row) => (row.MOBILE ? maskPhone(row.MOBILE) : '-') },
      {
        header: '국가',
        value: (row) => fmtNation(row.NATION, row.FRGN_YN === 'Y'),
      },
      { header: '지역', value: (row) => row.REGION || '-' },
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
      { header: '마케팅 동의', value: (row) => row.MARKETING_AGREE ?? '-' },
      {
        header: '마케팅 동의 변경일',
        value: (row) => fmtDateTime(row.MARKETING_AGREED_AT),
      },
      { header: '등록일자', value: (row) => fmtDateTime(row.CREATED) },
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

    const pairs: Array<[string, string | null]> = [
      ['등록일', formatDateRangeCondition(dateRange)],
      ['회원 구분', frgnLabel],
      ['마케팅 동의', marketingLabel],
    ];

    const trimmedKw = keyword.text.trim();
    if (trimmedKw) {
      if (keyword.field === 'name') {
        // Q-SYS-14: 개인정보 다운로드 이력 CONDITIONS의 이름은 마스킹 저장
        pairs.push(['이름', maskName(trimmedKw)]);
      } else if (keyword.field === 'mobile') {
        // Q-SYS-14: 전체 연락처는 마스킹, 일부 숫자는 숫자만 유지
        pairs.push(['연락처', maskPhoneQuery(trimmedKw)]);
      } else if (keyword.field === 'id') {
        pairs.push(['회원키', trimmedKw]);
      }
    }

    return buildConditions(pairs);
  }, [dateRange, frgnFilter, marketingFilter, keyword]);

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
        defaultSort={{ columnKey: 'CREATED', order: 'descend' }}
        onSortChange={setSortState}
      />
    </PagePanel>
  );
}
