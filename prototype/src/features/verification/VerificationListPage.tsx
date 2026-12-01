import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { DataTable } from '../../components/DataTable';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { ExcelButton, type ExcelColumn } from '../../components/ExcelButton';
import { KeywordSearch, type KeywordFieldOption } from '../../components/KeywordSearch';
import { MaskedName } from '../../components/MaskedName';
import { PagePanel } from '../../components/PagePanel';
import { SearchBar, SearchItem } from '../../components/SearchBar';
import { useDb } from '../../data/db';
import { buildContentsMap, partnerDisplayName } from '../../data/selectors';
import type { VjDgtRgdId, VjDgtRgdIdVerificate } from '../../data/types';
import {
  buildConditions,
  equalsId,
  formatDateRangeCondition,
  includesText,
  inDateRange,
  type DateRange,
} from '../../lib/filters';
import { fmtDateTime } from '../../lib/format';
import { maskName } from '../../lib/masking';
import {
  displayMemberName,
  isWithdrawn,
  WITHDRAWN_NAME,
} from '../../lib/memberDisplay';

type VerifKeywordField =
  | 'storecode'
  | 'partnerName'
  | 'applicantName'
  | 'memberId'
  | 'partnerId';

type VerificationRow = {
  row: VjDgtRgdIdVerificate;
  partnerName: string;
  member: VjDgtRgdId | null;
};

const KEYWORD_FIELDS: KeywordFieldOption[] = [
  { value: 'storecode', label: '가맹점코드' },
  { value: 'partnerName', label: '제휴처명' },
  { value: 'applicantName', label: '신청자명' },
  { value: 'memberId', label: '회원키' },
  { value: 'partnerId', label: '제휴처키' },
];

/**
 * MEM-02 회원 인증 관리 (패널 제목: '디지털 관광증 인증 목록', 기획서 6.5절, mem.html MEM-02, T22)
 */
export function VerificationListPage() {
  const verifications = useDb((s) => s.tables.VJ_DGT_RGD_ID_VERIFICATE);
  const members = useDb((s) => s.tables.VJ_DGT_RGD_ID);
  const partners = useDb((s) => s.tables.VJ_DGT_PARTNERS);
  const contents = useDb((s) => s.tables.MOCK_VJ_CONTENTS);

  const [createdRange, setCreatedRange] = useState<DateRange>([null, null]);
  const [changedRange, setChangedRange] = useState<DateRange>([null, null]);
  const [keyword, setKeyword] = useState<{ field: VerifKeywordField; text: string }>({
    field: 'storecode',
    text: '',
  });

  // 1,260건 조회 성능을 위해 회원·제휴처 정보를 Map으로 사전 구성
  const memberMap = useMemo(
    () => new Map<string, VjDgtRgdId>(members.map((m) => [m.ID, m])),
    [members]
  );

  const partnerNameMap = useMemo(() => {
    const contentsMap = buildContentsMap(contents);
    return new Map<string, string>(
      partners.map((p) => [p.PARTNERID, partnerDisplayName(p, contentsMap)])
    );
  }, [partners, contents]);

  const enrichedSorted = useMemo<VerificationRow[]>(() => {
    const list: VerificationRow[] = verifications.map((v) => ({
      row: v,
      partnerName: v.PARTNERID ? (partnerNameMap.get(v.PARTNERID) ?? '-') : '-',
      member: v.VJ_DGT_RGD_ID ? (memberMap.get(v.VJ_DGT_RGD_ID) ?? null) : null,
    }));
    // Q-MEM-04: 등록일자 최신순 고정
    list.sort((a, b) => b.row.CREATED.localeCompare(a.row.CREATED));
    return list;
  }, [verifications, partnerNameMap, memberMap]);

  const filteredRows = useMemo(() => {
    const kwText = keyword.text.trim();

    return enrichedSorted.filter((item) => {
      const { row, partnerName, member } = item;
      if (!inDateRange(row.CREATED, createdRange)) return false;
      if (!inDateRange(row.CHANGED, changedRange)) return false;

      if (kwText) {
        if (keyword.field === 'storecode') {
          if (!equalsId(row.STORECODE, kwText)) return false;
        } else if (keyword.field === 'partnerName') {
          if (!includesText(partnerName === '-' ? '' : partnerName, kwText)) return false;
        } else if (keyword.field === 'applicantName') {
          if (!includesText(member?.NAME ?? '', kwText)) return false;
        } else if (keyword.field === 'memberId') {
          if (!equalsId(row.VJ_DGT_RGD_ID, kwText)) return false;
        } else if (keyword.field === 'partnerId') {
          if (!equalsId(row.PARTNERID, kwText)) return false;
        }
      }

      return true;
    });
  }, [enrichedSorted, createdRange, changedRange, keyword]);

  const columns: ColumnsType<VerificationRow> = useMemo(
    () => [
      {
        title: '제휴처',
        key: 'partnerName',
        width: 190,
        render: (_val, item) => item.partnerName,
      },
      {
        title: '가맹점코드',
        key: 'STORECODE',
        width: 130,
        align: 'center',
        render: (_val, item) => (
          <span className="mono-text">{item.row.STORECODE}</span>
        ),
      },
      {
        title: '디지털 관광증 신청자',
        key: 'applicant',
        width: 148,
        align: 'center',
        // A-10: MEM-02 신청자는 링크 없음 (memberId 전달하지 않음), 탈퇴 회원은 '탈퇴회원'
        render: (_val, item) => (
          <MaskedName
            name={item.member?.NAME ?? null}
            withdrawn={isWithdrawn(item.member)}
          />
        ),
      },
      {
        // Q-MEM-04: 최신순 고정(▼), 머리글 정렬 전환 기능 없음
        title: '등록일자 ▼',
        key: 'CREATED',
        width: 142,
        align: 'center',
        render: (_val, item) => fmtDateTime(item.row.CREATED),
      },
      {
        title: '수정일자',
        key: 'CHANGED',
        width: 142,
        align: 'center',
        render: (_val, item) => fmtDateTime(item.row.CHANGED),
      },
      {
        title: '회원키',
        key: 'VJ_DGT_RGD_ID',
        width: 265,
        render: (_val, item) =>
          item.row.VJ_DGT_RGD_ID ? (
            <span className="mono-text">{item.row.VJ_DGT_RGD_ID}</span>
          ) : (
            '-'
          ),
      },
      {
        title: '제휴처키',
        key: 'PARTNERID',
        width: 112,
        align: 'center',
        render: (_val, item) =>
          item.row.PARTNERID ? (
            <span className="mono-text">{item.row.PARTNERID}</span>
          ) : (
            '-'
          ),
      },
    ],
    []
  );

  const excelColumns: ExcelColumn<VerificationRow>[] = useMemo(
    () => [
      { header: '번호', value: (_item, index) => filteredRows.length - index },
      { header: '제휴처', value: (item) => item.partnerName },
      { header: '가맹점코드', value: (item) => item.row.STORECODE },
      {
        header: '디지털 관광증 신청자',
        value: (item) => displayMemberName(item.member),
      },
      { header: '등록일자', value: (item) => fmtDateTime(item.row.CREATED) },
      { header: '수정일자', value: (item) => fmtDateTime(item.row.CHANGED) },
      { header: '회원키', value: (item) => item.row.VJ_DGT_RGD_ID ?? '-' },
      { header: '제휴처키', value: (item) => item.row.PARTNERID ?? '-' },
    ],
    [filteredRows.length]
  );

  const conditions = useMemo(() => {
    const pairs: Array<[string, string | null]> = [
      ['등록일', formatDateRangeCondition(createdRange)],
      ['수정일', formatDateRangeCondition(changedRange)],
    ];

    const trimmedKw = keyword.text.trim();
    if (trimmedKw) {
      const label =
        KEYWORD_FIELDS.find((f) => f.value === keyword.field)?.label ?? keyword.field;
      if (keyword.field === 'applicantName') {
        // Q-SYS-14: 신청자명 검색어도 마스킹하여 이력 저장('탈퇴회원'은 제외)
        pairs.push([
          label,
          trimmedKw === WITHDRAWN_NAME ? WITHDRAWN_NAME : maskName(trimmedKw),
        ]);
      } else {
        pairs.push([label, trimmedKw]);
      }
    }

    return buildConditions(pairs);
  }, [createdRange, changedRange, keyword]);

  return (
    <PagePanel title="디지털 관광증 인증 목록" privacy>
      <SearchBar>
        <SearchItem label="등록일">
          <DateRangeFilter value={createdRange} onChange={setCreatedRange} />
        </SearchItem>
        <SearchItem label="수정일">
          <DateRangeFilter value={changedRange} onChange={setChangedRange} />
        </SearchItem>
        <SearchItem>
          <KeywordSearch
            fields={KEYWORD_FIELDS}
            onSearch={(field, text) =>
              setKeyword({ field: field as VerifKeywordField, text })
            }
          />
        </SearchItem>
      </SearchBar>

      <div className="list-action-bar">
        <ExcelButton
          fileBaseName="회원인증"
          columns={excelColumns}
          rows={filteredRows}
          conditions={conditions}
        />
      </div>

      <DataTable<VerificationRow>
        columns={columns}
        rows={filteredRows}
        rowKey={(item) => item.row.ID}
        numbered
      />
    </PagePanel>
  );
}
