import { Button, Select, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { DataTable } from '../../components/DataTable';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import {
  KeywordSearch,
  type KeywordFieldOption,
} from '../../components/KeywordSearch';
import { MaskedName } from '../../components/MaskedName';
import { PagePanel } from '../../components/PagePanel';
import { SearchBar, SearchItem } from '../../components/SearchBar';
import { useDb } from '../../data/db';
import { activeCodes, adminName, codeName } from '../../data/selectors';
import type {
  AprvSts,
  NwdAdmin,
  VjDgtRgdId,
  VjDgtRgdIdAprvReq,
} from '../../data/types';
import { includesText, inDateRange, type DateRange } from '../../lib/filters';
import { fmtDateTime, fmtNumber } from '../../lib/format';
import { isWithdrawn } from '../../lib/memberDisplay';
import { AprvReqModal } from './AprvReqModal';

type AprvKeywordField = 'applicant' | 'actor';

type AprvReqRow = {
  row: VjDgtRgdIdAprvReq;
  member: VjDgtRgdId | null;
  actor: NwdAdmin | null;
};

const KEYWORD_FIELDS: KeywordFieldOption[] = [
  { value: 'applicant', label: '신청자' },
  { value: 'actor', label: '처리자' },
];

const DEFAULT_STATUS_OPTIONS: Array<{ value: AprvSts; label: string }> = [
  { value: 'PEND', label: '대기' },
  { value: 'APRV', label: '승인' },
  { value: 'RJCT', label: '거절' },
  { value: 'CNCL', label: '취소' },
];

const STATUS_TAG_COLOR: Record<AprvSts, string> = {
  PEND: 'orange',
  APRV: 'blue',
  RJCT: 'red',
  CNCL: 'default',
};

/**
 * MEM-03 고향사랑 기부 포인트 신청관리 (기획서 6.6절, mem.html MEM-03, T09)
 */
export function AprvReqPage() {
  const aprvReqs = useDb((s) => s.tables.VJ_DGT_RGD_ID_APRV_REQ);
  const members = useDb((s) => s.tables.VJ_DGT_RGD_ID);
  const admins = useDb((s) => s.tables.NWD_ADMIN);
  const codeGroups = useDb((s) => s.tables.NWD_CODE_GROUP);
  const codes = useDb((s) => s.tables.NWD_CODE);

  // 기본값: 승인적립요청타입 '승인적립'(SAVE), 요청상태 비움(전체), 기간 전체
  const [reqTypes, setReqTypes] = useState<string[]>(['SAVE']);
  const [statuses, setStatuses] = useState<AprvSts[]>([]);
  const [createdRange, setCreatedRange] = useState<DateRange>([null, null]);
  const [actRange, setActRange] = useState<DateRange>([null, null]);
  const [keyword, setKeyword] = useState<{
    field: AprvKeywordField;
    text: string;
  }>({
    field: 'applicant',
    text: '',
  });
  const [selectedReqId, setSelectedReqId] = useState<string | null>(null);

  const reqTypeOptions = useMemo(
    () =>
      activeCodes(
        { NWD_CODE_GROUP: codeGroups, NWD_CODE: codes },
        'aprvReqType'
      ).map((c) => ({ value: c.CODE, label: c.CODE_NAME })),
    [codeGroups, codes]
  );

  const statusOptions = useMemo(() => {
    const active = activeCodes(
      { NWD_CODE_GROUP: codeGroups, NWD_CODE: codes },
      'aprvSts'
    );
    if (active.length === 0) return DEFAULT_STATUS_OPTIONS;
    return active.map((c) => ({
      value: c.CODE as AprvSts,
      label: c.CODE_NAME,
    }));
  }, [codeGroups, codes]);

  const memberMap = useMemo(
    () => new Map<string, VjDgtRgdId>(members.map((m) => [m.ID, m])),
    [members]
  );

  const adminMap = useMemo(
    () => new Map<string, NwdAdmin>(admins.map((a) => [a.ADMIN_ID, a])),
    [admins]
  );

  const enrichedSorted = useMemo<AprvReqRow[]>(() => {
    const list: AprvReqRow[] = aprvReqs.map((row) => ({
      row,
      member: memberMap.get(row.VJ_DGT_RGD_ID) ?? null,
      actor: row.APRV_ACTOR_ID ? (adminMap.get(row.APRV_ACTOR_ID) ?? null) : null,
    }));
    // 등록일(CREATED) 내림차순 고정
    list.sort((a, b) => {
      const diff = b.row.CREATED.localeCompare(a.row.CREATED);
      if (diff !== 0) return diff;
      return b.row.APRV_REQ_ID.localeCompare(a.row.APRV_REQ_ID);
    });
    return list;
  }, [aprvReqs, memberMap, adminMap]);

  const filteredRows = useMemo(() => {
    const kwText = keyword.text.trim();

    return enrichedSorted.filter((item) => {
      const { row, member, actor } = item;

      // Q-MEM-05: 승인적립요청타입을 모두 지우면 전체로 본다
      if (reqTypes.length > 0 && !reqTypes.includes(row.APRV_REQ_TYPE)) {
        return false;
      }
      if (statuses.length > 0 && !statuses.includes(row.APRV_STS)) {
        return false;
      }
      if (!inDateRange(row.CREATED, createdRange)) {
        return false;
      }
      if (!inDateRange(row.APRV_ACT_DTM, actRange)) {
        return false;
      }

      if (kwText) {
        if (keyword.field === 'applicant') {
          if (!includesText(member?.NAME ?? '', kwText)) {
            return false;
          }
        } else if (keyword.field === 'actor') {
          if (!row.APRV_ACTOR_ID) {
            return false;
          }
          const matchedName = includesText(actor?.ADMIN_NAME ?? '', kwText);
          const matchedId = includesText(row.APRV_ACTOR_ID, kwText);
          if (!matchedName && !matchedId) {
            return false;
          }
        }
      }

      return true;
    });
  }, [enrichedSorted, reqTypes, statuses, createdRange, actRange, keyword]);

  const columns: ColumnsType<AprvReqRow> = useMemo(
    () => [
      {
        title: '승인적립요청타입',
        key: 'APRV_REQ_TYPE',
        width: 136,
        align: 'center',
        render: (_val, item) =>
          codeName(
            { NWD_CODE: codes },
            'aprvReqType',
            item.row.APRV_REQ_TYPE
          ) || '-',
      },
      {
        title: '승인적립요청 신청구분',
        key: 'APRV_REQ_FROM_TYPE',
        width: 156,
        align: 'center',
        render: (_val, item) =>
          item.row.APRV_REQ_FROM_TYPE
            ? codeName(
                { NWD_CODE: codes },
                'aprvReqFromType',
                item.row.APRV_REQ_FROM_TYPE
              )
            : '-',
      },
      {
        title: '신청자',
        key: 'applicant',
        width: 112,
        align: 'center',
        render: (_val, item) => (
          <MaskedName
            name={item.member?.NAME ?? null}
            memberId={item.member ? item.row.VJ_DGT_RGD_ID : null}
            withdrawn={isWithdrawn(item.member)}
          />
        ),
      },
      {
        title: '제주사랑포인트',
        key: 'APRV_REQ_PNT',
        width: 118,
        align: 'right',
        render: (_val, item) => fmtNumber(item.row.APRV_REQ_PNT),
      },
      {
        title: '등록일',
        key: 'CREATED',
        width: 144,
        align: 'center',
        render: (_val, item) => fmtDateTime(item.row.CREATED),
      },
      {
        title: '요청상태',
        key: 'APRV_STS',
        width: 92,
        align: 'center',
        render: (_val, item) => (
          <Tag
            color={STATUS_TAG_COLOR[item.row.APRV_STS]}
            style={{ marginInlineEnd: 0 }}
          >
            {codeName({ NWD_CODE: codes }, 'aprvSts', item.row.APRV_STS) ||
              item.row.APRV_STS}
          </Tag>
        ),
      },
      {
        title: '처리자',
        key: 'APRV_ACTOR_ID',
        width: 116,
        align: 'center',
        render: (_val, item) =>
          adminName({ NWD_ADMIN: admins }, item.row.APRV_ACTOR_ID),
      },
      {
        title: '조치일시',
        key: 'APRV_ACT_DTM',
        width: 144,
        align: 'center',
        render: (_val, item) => fmtDateTime(item.row.APRV_ACT_DTM),
      },
      {
        title: '처리',
        key: 'action',
        width: 84,
        align: 'center',
        render: (_val, item) => (
          <Button
            size="small"
            className="aprv-check-btn"
            onClick={() => setSelectedReqId(item.row.APRV_REQ_ID)}
          >
            확인
          </Button>
        ),
      },
    ],
    [codes, admins]
  );

  return (
    <PagePanel title="고향사랑 기부 포인트 신청관리" privacy>
      <SearchBar>
        <SearchItem label="승인적립요청타입">
          <Select<string[]>
            mode="multiple"
            aria-label="승인적립요청타입"
            placeholder="전체"
            optionFilterProp="label"
            allowClear
            value={reqTypes}
            options={reqTypeOptions}
            onChange={setReqTypes}
            style={{ minWidth: 148, maxWidth: 280 }}
          />
        </SearchItem>
        <SearchItem label="요청상태">
          <Select<AprvSts[]>
            mode="multiple"
            aria-label="요청상태"
            placeholder="전체"
            optionFilterProp="label"
            allowClear
            value={statuses}
            options={statusOptions}
            onChange={setStatuses}
            style={{ minWidth: 148, maxWidth: 280 }}
          />
        </SearchItem>
        <SearchItem label="등록일">
          <DateRangeFilter value={createdRange} onChange={setCreatedRange} />
        </SearchItem>
        <SearchItem label="조치일시">
          <DateRangeFilter value={actRange} onChange={setActRange} />
        </SearchItem>
        <SearchItem>
          <KeywordSearch
            fields={KEYWORD_FIELDS}
            onSearch={(field, text) =>
              setKeyword({ field: field as AprvKeywordField, text })
            }
          />
        </SearchItem>
      </SearchBar>

      <DataTable<AprvReqRow>
        columns={columns}
        rows={filteredRows}
        rowKey={(item) => item.row.APRV_REQ_ID}
      />

      <AprvReqModal
        reqId={selectedReqId}
        open={selectedReqId !== null}
        onClose={() => setSelectedReqId(null)}
      />
    </PagePanel>
  );
}
