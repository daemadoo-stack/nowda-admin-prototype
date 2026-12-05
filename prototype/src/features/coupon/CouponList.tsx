import { CloseOutlined } from '@ant-design/icons';
import { Button, Input, Select } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useRef, useState } from 'react';
import { usePerm } from '../../app/permission';
import { DataTable } from '../../components/DataTable';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import {
  KeywordSearch,
  type KeywordFieldOption,
} from '../../components/KeywordSearch';
import { PagePanel } from '../../components/PagePanel';
import { SearchBar, SearchItem } from '../../components/SearchBar';
import { YnSelect, type YnSelectValue } from '../../components/YnSelect';
import { YnTag } from '../../components/YnTag';
import { useDb } from '../../data/db';
import {
  buildContentsMap,
  couponQuantity,
  langExposure,
  partnerDisplayName,
} from '../../data/selectors';
import type { IssueType, VjDgtCoupon, VjDgtPartner } from '../../data/types';
import {
  equalsId,
  includesText,
  overlapsRange,
  type DateRange,
} from '../../lib/filters';
import { fmtDateTime, fmtNumber, fmtPeriod } from '../../lib/format';

type IssueTypeFilter = 'all' | IssueType;
type CouponKeywordField = 'name' | 'partnerId';

const ISSUE_TYPE_OPTIONS: Array<{ value: IssueTypeFilter; label: string }> = [
  { value: 'all', label: '전체' },
  { value: 'common', label: '공통' },
  { value: 'individual', label: '개별' },
];

const KEYWORD_FIELDS: KeywordFieldOption[] = [
  { value: 'name', label: '쿠폰명' },
  { value: 'partnerId', label: '제휴처ID' },
];

export type CouponListProps = {
  onCreate: () => void;
  onEdit: (couponId: string) => void;
  onOpenLog: (couponId: string) => void;
};

/**
 * PTN-03 제휴처 쿠폰 목록 (기획서 6.8절, ptn.html PTN-03, D-17, A-05, Q-PTN-07)
 */
export function CouponList({ onCreate, onEdit, onOpenLog }: CouponListProps) {
  const perm = usePerm();
  const coupons = useDb((s) => s.tables.VJ_DGT_COUPON);
  const couponCodes = useDb((s) => s.tables.VJ_DGT_COUPON_CODE);
  const partners = useDb((s) => s.tables.VJ_DGT_PARTNERS);
  const contents = useDb((s) => s.tables.MOCK_VJ_CONTENTS);

  // [확정 D-17] 제휴처명 글자 입력 검색 (비우면 전체, Enter·[검색]으로 반영, [×]는 지우고 바로 반영)
  const [partnerNameDraft, setPartnerNameDraft] = useState<string>('');
  const [appliedPartnerName, setAppliedPartnerName] = useState<string>('');

  const [issueType, setIssueType] = useState<IssueTypeFilter>('all');
  const [useYnKr, setUseYnKr] = useState<YnSelectValue>('all');
  const [useYn, setUseYn] = useState<YnSelectValue>('all');
  const [periodRange, setPeriodRange] = useState<DateRange>([null, null]);

  const [appliedKeyword, setAppliedKeyword] = useState<{
    field: CouponKeywordField;
    text: string;
  }>({
    field: 'name',
    text: '',
  });
  const keywordDraftRef = useRef<{ field: CouponKeywordField; text: string }>({
    field: 'name',
    text: '',
  });

  const contentsMap = useMemo(() => buildContentsMap(contents), [contents]);

  const partnerMap = useMemo(() => {
    const map = new Map<string, VjDgtPartner>();
    for (const p of partners) {
      map.set(p.PARTNERID, p);
    }
    return map;
  }, [partners]);

  const handleApplyPartnerSearch = () => {
    setAppliedPartnerName(partnerNameDraft);
    setAppliedKeyword({ ...keywordDraftRef.current });
  };

  const handleClearPartnerName = () => {
    setPartnerNameDraft('');
    setAppliedPartnerName('');
  };

  const handleKeywordSearch = (field: string, text: string) => {
    const nextField = field as CouponKeywordField;
    keywordDraftRef.current = { field: nextField, text };
    setAppliedKeyword({ field: nextField, text });
    setAppliedPartnerName(partnerNameDraft);
  };

  const filteredRows = useMemo(() => {
    const partnerQuery = appliedPartnerName.trim();
    const kwText = appliedKeyword.text.trim();

    return coupons.filter((coupon) => {
      if (partnerQuery) {
        const partner = partnerMap.get(coupon.PARTNERID);
        const displayName = partnerDisplayName(partner, contentsMap);
        if (!includesText(displayName, partnerQuery)) return false;
      }

      if (issueType !== 'all' && coupon.ISSUE_TYPE !== issueType) return false;
      if (useYnKr !== 'all' && coupon.USEYN_KR !== useYnKr) return false;
      if (useYn !== 'all' && coupon.USEYN !== useYn) return false;
      if (!overlapsRange(coupon.STDAY, coupon.FNSDAY, periodRange)) return false;

      if (kwText) {
        if (appliedKeyword.field === 'partnerId') {
          if (
            !equalsId(coupon.PARTNERID.toUpperCase(), kwText.toUpperCase())
          ) {
            return false;
          }
        } else {
          if (!includesText(coupon.COUPON_NAME_KR, kwText)) {
            return false;
          }
        }
      }

      return true;
    });
  }, [
    coupons,
    appliedPartnerName,
    issueType,
    useYnKr,
    useYn,
    periodRange,
    appliedKeyword,
    partnerMap,
    contentsMap,
  ]);

  const columns: ColumnsType<VjDgtCoupon> = useMemo(
    () => [
      {
        title: '쿠폰명',
        dataIndex: 'COUPON_NAME_KR',
        key: 'COUPON_NAME_KR',
        align: 'left',
        render: (name: string, record) => (
          <button
            type="button"
            className="coupon-name-link"
            onClick={() => onEdit(record.COUPONID)}
          >
            {name}
          </button>
        ),
      },
      {
        title: '제휴처명',
        dataIndex: 'PARTNERID',
        key: 'PARTNERID',
        align: 'left',
        render: (partnerId: string) => {
          const partner = partnerMap.get(partnerId);
          const displayName = partnerDisplayName(partner, contentsMap);
          const isInactive = partner?.USEYN === 'n';
          return (
            <span>
              {displayName}
              {isInactive && (
                <span className="coupon-partner-inactive"> (사용 안 함)</span>
              )}
            </span>
          );
        },
      },
      {
        title: '발행방식',
        dataIndex: 'ISSUE_TYPE',
        key: 'ISSUE_TYPE',
        width: 84,
        align: 'center',
        render: (val: IssueType) => (val === 'common' ? '공통' : '개별'),
      },
      {
        title: '운영 유효기간',
        key: 'period',
        width: 204,
        align: 'center',
        render: (_val, record) => fmtPeriod(record.STDAY, record.FNSDAY),
      },
      {
        title: (
          <div className="coupon-qty-header">
            <div>수량현황</div>
            <div className="coupon-qty-sub">전체/대기/발급/사용</div>
          </div>
        ),
        key: 'quantity',
        width: 156,
        align: 'center',
        render: (_val, record) => {
          if (record.ISSUE_TYPE === 'common') {
            return '무제한';
          }
          const q = couponQuantity(
            { VJ_DGT_COUPON_CODE: couponCodes },
            record.COUPONID
          );
          return (
            <span className="mono-text">
              {`${fmtNumber(q.total)} / ${fmtNumber(q.wait)} / ${fmtNumber(q.issued)} / ${fmtNumber(q.used)}`}
            </span>
          );
        },
      },
      {
        title: '언어별 노출',
        key: 'langExposure',
        width: 130,
        align: 'center',
        render: (_val, record) => langExposure(record, 'COUPON_NAME'),
      },
      {
        title: '전체 사용여부',
        dataIndex: 'USEYN',
        key: 'USEYN',
        width: 102,
        align: 'center',
        render: (val: string) => <YnTag value={val} />,
      },
      {
        title: '등록일시',
        dataIndex: 'CREATED',
        key: 'CREATED',
        width: 148,
        align: 'center',
        sorter: (a, b) =>
          a.CREATED.localeCompare(b.CREATED) ||
          a.COUPONID.localeCompare(b.COUPONID),
        render: (val: string) => fmtDateTime(val),
      },
      {
        title: '관리',
        key: 'action',
        width: 78,
        align: 'center',
        render: (_val, record) => (
          <Button size="small" onClick={() => onOpenLog(record.COUPONID)}>
            로그
          </Button>
        ),
      },
    ],
    [partnerMap, contentsMap, couponCodes, onEdit, onOpenLog]
  );

  return (
    <PagePanel title="제휴처 쿠폰 관리" privacy>
      <SearchBar>
        <SearchItem label="제휴처명">
          <div className="coupon-partner-search">
            <Input
              aria-label="제휴처명"
              value={partnerNameDraft}
              placeholder="제휴처명 입력"
              onChange={(e) => setPartnerNameDraft(e.target.value)}
              onPressEnter={handleApplyPartnerSearch}
              style={{ width: 160 }}
            />
            <Button
              icon={<CloseOutlined />}
              aria-label="제휴처명 지우기"
              title="제휴처명 지우기"
              onClick={handleClearPartnerName}
            />
          </div>
        </SearchItem>

        <SearchItem label="발행방식">
          <Select<IssueTypeFilter>
            aria-label="발행방식"
            value={issueType}
            options={ISSUE_TYPE_OPTIONS}
            onChange={setIssueType}
            style={{ width: 92 }}
          />
        </SearchItem>

        <SearchItem label="사용여부">
          <YnSelect value={useYnKr} onChange={setUseYnKr} />
        </SearchItem>

        <SearchItem label="전체 사용여부">
          <YnSelect
            value={useYn}
            onChange={setUseYn}
            ariaLabel="전체 사용여부"
          />
        </SearchItem>

        <SearchItem label="운영기간">
          <DateRangeFilter value={periodRange} onChange={setPeriodRange} />
        </SearchItem>

        <SearchItem>
          <KeywordSearch
            fields={KEYWORD_FIELDS}
            onInputChange={(field, text) => {
              keywordDraftRef.current = {
                field: field as CouponKeywordField,
                text,
              };
            }}
            onSearch={handleKeywordSearch}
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

      <DataTable<VjDgtCoupon>
        columns={columns}
        rows={filteredRows}
        rowKey="COUPONID"
        numbered
        defaultSort={{ columnKey: 'CREATED', order: 'descend' }}
      />
    </PagePanel>
  );
}
