import { Button, Select, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { usePerm } from '../../app/permission';
import { useUnsavedGuard } from '../../app/unsaved';
import { DataTable } from '../../components/DataTable';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { ExcelButton, type ExcelColumn } from '../../components/ExcelButton';
import { KeywordSearch, type KeywordFieldOption } from '../../components/KeywordSearch';
import { MaskedName } from '../../components/MaskedName';
import { PagePanel } from '../../components/PagePanel';
import { SearchBar, SearchItem } from '../../components/SearchBar';
import { useDb } from '../../data/db';
import {
  activeCodes,
  adminName,
  buildContentsMap,
  codeName,
  partnerDisplayName,
} from '../../data/selectors';
import type {
  GrantMethod,
  NwdPointGrant,
  NwdPointGrantLog,
  PointType,
  VjDgtBadgePolicy,
  VjDgtPartner,
  VjDgtRgdId,
  YN,
} from '../../data/types';
import {
  buildConditions,
  digitsOnly,
  equalsId,
  formatDateRangeCondition,
  includesText,
  inDateRange,
  maskPhoneQuery,
  type DateRange,
} from '../../lib/filters';
import { fmtDateTime, fmtPoint, fmtNumber } from '../../lib/format';
import { maskName } from '../../lib/masking';
import {
  displayMemberName,
  isWithdrawn,
  WITHDRAWN_NAME,
} from '../../lib/memberDisplay';
import { GRANT_METHOD_LABEL, GRANT_METHOD_ORDER } from '../../lib/pointRules';
import { PointGrantModal } from './PointGrantModal';

type TypeFilter = 'all' | PointType;
type MethodFilter = 'all' | GrantMethod;
type StatusFilter = 'all' | YN;
type PointKeywordField =
  | 'name'
  | 'mobile'
  | 'memberId'
  | 'partnerName'
  | 'badgeName'
  | 'grantId';

type GrantRow = {
  grant: NwdPointGrant;
  member: VjDgtRgdId | null;
  targetText: string;
  partnerText: string;
  badgeText: string;
  lastChanged: string | null;
};

const METHOD_OPTIONS: Array<{ value: MethodFilter; label: string }> = [
  { value: 'all', label: '전체' },
  ...GRANT_METHOD_ORDER.map((m) => ({ value: m as MethodFilter, label: GRANT_METHOD_LABEL[m] })),
];

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: '전체' },
  { value: 'y', label: '정상' },
  { value: 'n', label: '삭제' },
];

const KEYWORD_FIELDS: KeywordFieldOption[] = [
  { value: 'name', label: '회원명' },
  { value: 'mobile', label: '연락처' },
  { value: 'memberId', label: '회원키' },
  { value: 'partnerName', label: '제휴처명' },
  { value: 'badgeName', label: '배지명' },
  { value: 'grantId', label: '부여 내역 ID' },
];

const DELETED_POINT_STYLE: React.CSSProperties = {
  color: '#9ca3af',
  textDecoration: 'line-through',
};

/**
 * MEM-04 포인트 부여내역 (기획서 6.21절, mem.html MEM-04, T38)
 * 회원이 받은 제주사랑포인트를 한 건씩 보여 주는 원장 목록. 검색·합계·엑셀·부여·수정·삭제(팝업).
 */
export function PointHistoryPage() {
  const perm = usePerm();
  const grants = useDb((s) => s.tables.NWD_POINT_GRANT);
  const logs = useDb((s) => s.tables.NWD_POINT_GRANT_LOG);
  const members = useDb((s) => s.tables.VJ_DGT_RGD_ID);
  const partners = useDb((s) => s.tables.VJ_DGT_PARTNERS);
  const badges = useDb((s) => s.tables.VJ_DGT_BADGE_POLICY);
  const contents = useDb((s) => s.tables.MOCK_VJ_CONTENTS);
  const admins = useDb((s) => s.tables.NWD_ADMIN);
  const codes = useDb((s) => s.tables.NWD_CODE);
  const codeGroups = useDb((s) => s.tables.NWD_CODE_GROUP);

  const [dateRange, setDateRange] = useState<DateRange>([null, null]);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [methodFilter, setMethodFilter] = useState<MethodFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('y');
  const [keyword, setKeyword] = useState<{ field: PointKeywordField; text: string }>({
    field: 'name',
    text: '',
  });
  const [keywordError, setKeywordError] = useState<string | null>(null);
  const [modal, setModal] = useState<{ open: boolean; grantId: string | null }>({
    open: false,
    grantId: null,
  });
  const [modalDirty, setModalDirty] = useState(false);
  useUnsavedGuard(modalDirty);

  const typeOptions = useMemo(
    () => [
      { value: 'all' as TypeFilter, label: '전체' },
      ...activeCodes({ NWD_CODE_GROUP: codeGroups, NWD_CODE: codes }, 'pointType').map(
        (c) => ({ value: c.CODE as TypeFilter, label: c.CODE_NAME })
      ),
    ],
    [codes, codeGroups]
  );

  const memberMap = useMemo(
    () => new Map<string, VjDgtRgdId>(members.map((m) => [m.ID, m])),
    [members]
  );
  const partnerMap = useMemo(
    () => new Map<string, VjDgtPartner>(partners.map((p) => [p.PARTNERID, p])),
    [partners]
  );
  const badgeMap = useMemo(
    () => new Map<string, VjDgtBadgePolicy>(badges.map((b) => [b.BADGEID, b])),
    [badges]
  );

  // 그 내역의 가장 최근 변경 이력 일시
  const lastLogMap = useMemo(() => {
    const map = new Map<string, NwdPointGrantLog>();
    for (const log of logs) {
      const cur = map.get(log.GRANTID);
      if (!cur || log.CREATED >= cur.CREATED) map.set(log.GRANTID, log);
    }
    return map;
  }, [logs]);

  // 정렬: 부여일시 내림차순 → 부여 내역 ID 내림차순 고정
  const enrichedSorted = useMemo<GrantRow[]>(() => {
    const contentsMap = buildContentsMap(contents);
    const list: GrantRow[] = grants.map((g) => {
      const partner = g.PARTNERID ? partnerMap.get(g.PARTNERID) : undefined;
      const badge = g.BADGEID ? badgeMap.get(g.BADGEID) : undefined;
      const partnerText = partner ? partnerDisplayName(partner, contentsMap) : '';
      const badgeText = badge ? badge.BADGE_NAME_KR : '';
      let targetText = '-';
      if (g.POINT_TYPE === 'VISIT') targetText = partnerText || '-';
      else if (g.POINT_TYPE === 'BADGE') targetText = badgeText || '-';
      else if (g.POINT_TYPE === 'HOMETOWN')
        targetText = g.APRV_REQ_ID ? `신청 ${g.APRV_REQ_ID}` : '-';
      return {
        grant: g,
        member: memberMap.get(g.VJ_DGT_RGD_ID) ?? null,
        targetText,
        partnerText,
        badgeText,
        lastChanged: lastLogMap.get(g.GRANTID)?.CREATED ?? null,
      };
    });
    list.sort((a, b) => {
      if (a.grant.GRANT_AT !== b.grant.GRANT_AT) {
        return a.grant.GRANT_AT < b.grant.GRANT_AT ? 1 : -1;
      }
      return b.grant.GRANTID.localeCompare(a.grant.GRANTID);
    });
    return list;
  }, [grants, contents, partnerMap, badgeMap, memberMap, lastLogMap]);

  const handleKeywordSearch = (field: string, text: string) => {
    const typedField = field as PointKeywordField;
    const trimmed = text.trim();
    // 연락처 검색어에 숫자가 하나도 없으면 검색하지 않고 안내 문구 표시 (MEM-01과 같은 방식)
    if (typedField === 'mobile' && trimmed !== '' && digitsOnly(trimmed).length === 0) {
      setKeywordError('연락처는 숫자로 입력하세요.');
      return;
    }
    setKeywordError(null);
    setKeyword({ field: typedField, text });
  };

  const filteredRows = useMemo(() => {
    const kwText = keyword.text.trim();
    const kwDigits = keyword.field === 'mobile' ? digitsOnly(kwText) : '';

    return enrichedSorted.filter((item) => {
      const { grant, member } = item;
      if (!inDateRange(grant.GRANT_AT, dateRange)) return false;
      if (typeFilter !== 'all' && grant.POINT_TYPE !== typeFilter) return false;
      if (methodFilter !== 'all' && grant.GRANT_METHOD !== methodFilter) return false;
      if (statusFilter !== 'all' && grant.USEYN !== statusFilter) return false;

      if (kwText) {
        switch (keyword.field) {
          case 'name':
            if (!includesText(member?.NAME ?? '', kwText)) return false;
            break;
          case 'mobile':
            if (!digitsOnly(member?.MOBILE ?? '').includes(kwDigits)) return false;
            break;
          case 'memberId':
            if (!includesText(grant.VJ_DGT_RGD_ID, kwText)) return false;
            break;
          case 'partnerName':
            if (!item.partnerText || !includesText(item.partnerText, kwText)) return false;
            break;
          case 'badgeName':
            if (!item.badgeText || !includesText(item.badgeText, kwText)) return false;
            break;
          case 'grantId':
            if (!equalsId(grant.GRANTID, kwText)) return false;
            break;
        }
      }
      return true;
    });
  }, [enrichedSorted, dateRange, typeFilter, methodFilter, statusFilter, keyword]);

  const pointTypeName = (type: string) => codeName({ NWD_CODE: codes }, 'pointType', type);

  const totalHint = useMemo(() => {
    let sum = 0;
    for (const item of filteredRows) {
      if (item.grant.USEYN === 'y') sum += item.grant.POINT;
    }
    let hint = `· 포인트 합계 ${fmtNumber(sum)}P (상태 '정상'인 내역만 더함)`;
    if (filteredRows.length > 0) {
      const firstId = filteredRows[0].grant.VJ_DGT_RGD_ID;
      if (filteredRows.every((r) => r.grant.VJ_DGT_RGD_ID === firstId)) {
        const member = memberMap.get(firstId);
        if (member) {
          hint += ` · 이 회원의 제주사랑포인트 ${fmtNumber(member.JEJULOVEPOINT)}P`;
        }
      }
    }
    return hint;
  }, [filteredRows, memberMap]);

  const columns: ColumnsType<GrantRow> = useMemo(
    () => [
      {
        title: '부여일시',
        key: 'GRANT_AT',
        width: 142,
        align: 'center',
        render: (_v, item) => fmtDateTime(item.grant.GRANT_AT),
      },
      {
        title: '회원',
        key: 'member',
        width: 112,
        align: 'center',
        render: (_v, item) => {
          const withdrawn = isWithdrawn(item.member);
          return (
            // 이름 링크(CMN-P03)를 눌러도 행 클릭(팝업 열기)이 함께 일어나지 않게 전파를 막는다
            <span onClick={(e) => e.stopPropagation()}>
              <MaskedName
                name={item.member?.NAME ?? null}
                memberId={item.member && !withdrawn ? item.grant.VJ_DGT_RGD_ID : null}
                withdrawn={withdrawn}
              />
            </span>
          );
        },
      },
      {
        title: '포인트 종류',
        key: 'POINT_TYPE',
        width: 112,
        align: 'center',
        render: (_v, item) => pointTypeName(item.grant.POINT_TYPE),
      },
      {
        title: '포인트',
        key: 'POINT',
        width: 96,
        align: 'right',
        render: (_v, item) => (
          <span style={item.grant.USEYN === 'n' ? DELETED_POINT_STYLE : undefined}>
            {fmtPoint(item.grant.POINT)}
          </span>
        ),
      },
      {
        title: '대상',
        key: 'target',
        width: 200,
        render: (_v, item) => item.targetText,
      },
      {
        title: '부여 방식',
        key: 'GRANT_METHOD',
        width: 96,
        align: 'center',
        render: (_v, item) => GRANT_METHOD_LABEL[item.grant.GRANT_METHOD],
      },
      {
        title: '부여자',
        key: 'GRANTED_BY',
        width: 112,
        align: 'center',
        render: (_v, item) => adminName({ NWD_ADMIN: admins }, item.grant.GRANTED_BY),
      },
      {
        title: '메모',
        key: 'MEMO',
        width: 220,
        render: (_v, item) =>
          item.grant.MEMO ? (
            <span className="point-memo-cell" title={item.grant.MEMO}>
              {item.grant.MEMO}
            </span>
          ) : (
            '-'
          ),
      },
      {
        title: '상태',
        key: 'USEYN',
        width: 72,
        align: 'center',
        render: (_v, item) =>
          item.grant.USEYN === 'y' ? (
            '정상'
          ) : (
            <Tag color="default" style={{ marginInlineEnd: 0 }}>
              삭제
            </Tag>
          ),
      },
      {
        title: '최종 변경',
        key: 'lastChanged',
        width: 142,
        align: 'center',
        render: (_v, item) => (item.lastChanged ? fmtDateTime(item.lastChanged) : '-'),
      },
      {
        title: '회원키',
        key: 'VJ_DGT_RGD_ID',
        width: 265,
        render: (_v, item) => <span className="mono-text">{item.grant.VJ_DGT_RGD_ID}</span>,
      },
      {
        title: '부여 내역 ID',
        key: 'GRANTID',
        width: 118,
        render: (_v, item) => <span className="mono-text">{item.grant.GRANTID}</span>,
      },
    ],
    [admins, codes]
  );

  const excelColumns: ExcelColumn<GrantRow>[] = useMemo(
    () => [
      { header: '번호', value: (_item, index) => filteredRows.length - index },
      { header: '부여일시', value: (item) => fmtDateTime(item.grant.GRANT_AT) },
      { header: '회원', value: (item) => displayMemberName(item.member) },
      { header: '포인트 종류', value: (item) => pointTypeName(item.grant.POINT_TYPE) },
      { header: '포인트', value: (item) => item.grant.POINT },
      { header: '대상', value: (item) => item.targetText },
      { header: '부여 방식', value: (item) => GRANT_METHOD_LABEL[item.grant.GRANT_METHOD] },
      {
        header: '부여자',
        value: (item) => adminName({ NWD_ADMIN: admins }, item.grant.GRANTED_BY),
      },
      { header: '메모', value: (item) => item.grant.MEMO ?? '-' },
      { header: '상태', value: (item) => (item.grant.USEYN === 'y' ? '정상' : '삭제') },
      {
        header: '최종 변경',
        value: (item) => (item.lastChanged ? fmtDateTime(item.lastChanged) : '-'),
      },
      { header: '회원키', value: (item) => item.grant.VJ_DGT_RGD_ID },
      { header: '부여 내역 ID', value: (item) => item.grant.GRANTID },
    ],
    [filteredRows.length, admins, codes]
  );

  const conditions = useMemo(() => {
    const typeLabel =
      typeFilter === 'all' ? null : codeName({ NWD_CODE: codes }, 'pointType', typeFilter);
    const methodLabel = methodFilter === 'all' ? null : GRANT_METHOD_LABEL[methodFilter];
    const statusLabel = statusFilter === 'all' ? null : statusFilter === 'y' ? '정상' : '삭제';

    const pairs: Array<[string, string | null]> = [
      ['부여일시', formatDateRangeCondition(dateRange)],
      ['포인트 종류', typeLabel],
      ['부여 방식', methodLabel],
      ['상태', statusLabel],
    ];

    const trimmedKw = keyword.text.trim();
    if (trimmedKw) {
      const label = KEYWORD_FIELDS.find((f) => f.value === keyword.field)?.label ?? keyword.field;
      if (keyword.field === 'name') {
        // Q-SYS-14: 이름 검색어는 마스킹해 이력에 저장('탈퇴회원'은 그대로)
        pairs.push([label, trimmedKw === WITHDRAWN_NAME ? WITHDRAWN_NAME : maskName(trimmedKw)]);
      } else if (keyword.field === 'mobile') {
        pairs.push([label, maskPhoneQuery(trimmedKw)]);
      } else {
        pairs.push([label, trimmedKw]);
      }
    }
    return buildConditions(pairs);
  }, [dateRange, typeFilter, methodFilter, statusFilter, keyword, codes]);

  return (
    <PagePanel title="포인트 부여내역" privacy>
      <SearchBar>
        <SearchItem label="부여일시">
          <DateRangeFilter value={dateRange} onChange={setDateRange} />
        </SearchItem>
        <SearchItem label="포인트 종류">
          <Select<TypeFilter>
            aria-label="포인트 종류"
            value={typeFilter}
            options={typeOptions}
            onChange={setTypeFilter}
            style={{ width: 132 }}
          />
        </SearchItem>
        <SearchItem label="부여 방식">
          <Select<MethodFilter>
            aria-label="부여 방식"
            value={methodFilter}
            options={METHOD_OPTIONS}
            onChange={setMethodFilter}
            style={{ width: 112 }}
          />
        </SearchItem>
        <SearchItem label="상태">
          <Select<StatusFilter>
            aria-label="상태"
            value={statusFilter}
            options={STATUS_OPTIONS}
            onChange={setStatusFilter}
            style={{ width: 92 }}
          />
        </SearchItem>
        <SearchItem>
          <KeywordSearch
            fields={KEYWORD_FIELDS}
            onSearch={handleKeywordSearch}
            error={keywordError}
            onInputChange={() => {
              if (keywordError) setKeywordError(null);
            }}
          />
        </SearchItem>
      </SearchBar>

      <div className="list-action-bar">
        {perm.update && (
          <Button type="primary" onClick={() => setModal({ open: true, grantId: null })}>
            포인트 부여
          </Button>
        )}
        <ExcelButton
          fileBaseName="포인트부여내역"
          sheetName="포인트 부여내역"
          screenId="MEM-04"
          columns={excelColumns}
          rows={filteredRows}
          conditions={conditions}
        />
      </div>

      <DataTable<GrantRow>
        columns={columns}
        rows={filteredRows}
        rowKey={(item) => item.grant.GRANTID}
        numbered
        totalHint={totalHint}
        onRowClick={(item) => setModal({ open: true, grantId: item.grant.GRANTID })}
      />

      <PointGrantModal
        open={modal.open}
        grantId={modal.grantId}
        onClose={() => {
          setModal((prev) => ({ ...prev, open: false }));
          setModalDirty(false);
        }}
        onDirtyChange={setModalDirty}
      />
    </PagePanel>
  );
}
