import { Button, Select } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import {
  DataTable,
  sortRowsBy,
  type DataTableSort,
} from '../../components/DataTable';
import { ExcelButton, type ExcelColumn } from '../../components/ExcelButton';
import { FormFooter } from '../../components/FormFooter';
import { MemberInfoModal } from '../../components/MemberInfoModal';
import { PagePanel } from '../../components/PagePanel';
import { PartnerNameText } from '../../components/PartnerNameText';
import { useDb } from '../../data/db';
import {
  buildContentsMap,
  couponCodeStats,
} from '../../data/selectors';
import type {
  CodeStatus,
  VjDgtCouponCode,
  VjDgtRgdId,
} from '../../data/types';
import { buildConditions } from '../../lib/filters';
import { fmtDateTime, fmtNumber } from '../../lib/format';
import {
  displaySnapshotName,
  isWithdrawn,
  WITHDRAWN_NAME,
} from '../../lib/memberDisplay';

type CodeStatusFilter = 'all' | CodeStatus;

type CouponCodeRow = {
  row: VjDgtCouponCode;
  member: VjDgtRgdId | null;
};

const CODE_STATUS_LABEL: Record<CodeStatus, string> = {
  wait: '발행 대기',
  issued: '발행 완료',
  used: '사용 완료',
};

const CODE_STATUS_OPTIONS: Array<{ value: CodeStatusFilter; label: string }> = [
  { value: 'all', label: '전체' },
  { value: 'wait', label: '발행 대기' },
  { value: 'issued', label: '발행 완료' },
  { value: 'used', label: '사용 완료' },
];

const DEFAULT_SORT: DataTableSort = {
  columnKey: 'ISSUED_DATE',
  order: 'descend',
};

const COMMON_ISSUE_DESC =
  '공통 쿠폰은 업로드한 코드 대장이 없고, 회원이 쿠폰함에 처음 담을 때 코드가 만들어집니다. 사용 후 다시 받으면 같은 코드가 발행 완료로 돌아가고 사용 횟수가 쌓입니다.';

const INDIVIDUAL_ISSUE_DESC =
  '업로드한 업체 제공 쿠폰번호가 발행 대기로 들어가 회원 1명에게 1개씩 발급됩니다.';

/**
 * PTN-05 기본 정렬(사용자 발급 시각 descend) 기준 비교 함수:
 * - DataTable은 descend 정렬 시 -compare(a, b)를 적용하므로
 *   1) ISSUED_DATE가 있는 행: descend에서 최신순(내림차순), 동률 시 CODEID 내림차순
 *   2) ISSUED_DATE가 없는 행(wait): descend에서 뒤쪽에 배치되고 CREATED 오름차순(동률 시 CODEID 오름차순)
 */
function compareCouponCodeForAsc(a: CouponCodeRow, b: CouponCodeRow): number {
  const aIssued = a.row.ISSUED_DATE;
  const bIssued = b.row.ISSUED_DATE;

  if (aIssued && bIssued) {
    return (
      aIssued.localeCompare(bIssued) ||
      a.row.CODEID.localeCompare(b.row.CODEID)
    );
  }

  if (!aIssued && !bIssued) {
    return (
      b.row.CREATED.localeCompare(a.row.CREATED) ||
      b.row.CODEID.localeCompare(a.row.CODEID)
    );
  }

  return aIssued ? 1 : -1;
}

export type CouponCodeLogProps = {
  couponId: string;
  onClose: () => void;
};

/**
 * PTN-05 업체 제공 코드 관리 [로그] (기획서 6.8절, ptn.html PTN-05, T13)
 * - 조회 전용 (코드 추가·삭제·상태 변경 없음)
 * - 대상 = 이 쿠폰의 USEYN 'y' 코드
 * - 발급 사용자명은 displaySnapshotName으로 표시하고, 연결 회원이 탈퇴 회원이면 링크를 걸지 않는다.
 */
export function CouponCodeLog({ couponId, onClose }: CouponCodeLogProps) {
  const coupons = useDb((s) => s.tables.VJ_DGT_COUPON);
  const couponCodes = useDb((s) => s.tables.VJ_DGT_COUPON_CODE);
  const partners = useDb((s) => s.tables.VJ_DGT_PARTNERS);
  const contents = useDb((s) => s.tables.MOCK_VJ_CONTENTS);
  const members = useDb((s) => s.tables.VJ_DGT_RGD_ID);

  const [statusFilter, setStatusFilter] = useState<CodeStatusFilter>('all');
  const [sortState, setSortState] = useState<DataTableSort | null>(DEFAULT_SORT);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);

  const coupon = useMemo(
    () => coupons.find((c) => c.COUPONID === couponId) ?? null,
    [coupons, couponId]
  );

  const contentsMap = useMemo(() => buildContentsMap(contents), [contents]);

  const couponPartner = useMemo(
    () =>
      coupon ? partners.find((p) => p.PARTNERID === coupon.PARTNERID) : undefined,
    [coupon, partners]
  );

  const memberMap = useMemo(
    () => new Map<string, VjDgtRgdId>(members.map((m) => [m.ID, m])),
    [members]
  );

  // 코드 발급 현황은 이 쿠폰의 사용여부 Y 코드 전체 기준(코드 상태 필터와 무관)
  const stats = useMemo(
    () => couponCodeStats({ VJ_DGT_COUPON_CODE: couponCodes }, couponId),
    [couponCodes, couponId]
  );

  const activeRows = useMemo<CouponCodeRow[]>(() => {
    const list: CouponCodeRow[] = [];
    for (const row of couponCodes) {
      if (row.COUPONID !== couponId || row.USEYN !== 'y') continue;
      const member = row.VJ_DGT_RGD_ID
        ? (memberMap.get(row.VJ_DGT_RGD_ID) ?? null)
        : null;
      list.push({ row, member });
    }
    return list;
  }, [couponCodes, couponId, memberMap]);

  const filteredRows = useMemo(() => {
    if (statusFilter === 'all') return activeRows;
    return activeRows.filter((item) => item.row.CODE_STATUS === statusFilter);
  }, [activeRows, statusFilter]);

  const columns: ColumnsType<CouponCodeRow> = useMemo(
    () => [
      {
        title: '쿠폰 번호',
        key: 'COUPON_CODE',
        align: 'left',
        render: (_val, item) => (
          <span className="mono-text">{item.row.COUPON_CODE}</span>
        ),
      },
      {
        title: '코드 상태',
        key: 'CODE_STATUS',
        width: 112,
        align: 'center',
        render: (_val, item) => CODE_STATUS_LABEL[item.row.CODE_STATUS],
      },
      {
        title: '발급 사용자명',
        key: 'USER_NAME',
        width: 136,
        align: 'center',
        render: (_val, item) => {
          const displayName = displaySnapshotName(item.row.USER_NAME);
          const memberId = item.row.VJ_DGT_RGD_ID;
          const canLink =
            Boolean(memberId) &&
            !isWithdrawn(item.member) &&
            displayName !== '-' &&
            displayName !== WITHDRAWN_NAME;

          if (!canLink || !memberId) {
            return <span>{displayName}</span>;
          }

          return (
            <button
              type="button"
              className="masked-name-link"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedMemberId(memberId);
              }}
            >
              {displayName}
            </button>
          );
        },
      },
      {
        title: '사용자 발급 시각',
        key: 'ISSUED_DATE',
        width: 162,
        align: 'center',
        sorter: compareCouponCodeForAsc,
        render: (_val, item) => fmtDateTime(item.row.ISSUED_DATE),
      },
      {
        title: '사용 횟수',
        key: 'USE_COUNT',
        width: 100,
        align: 'right',
        render: (_val, item) => fmtNumber(item.row.USE_COUNT),
      },
      {
        title: '최근 사용 시각',
        key: 'LAST_USED_AT',
        width: 162,
        align: 'center',
        render: (_val, item) => fmtDateTime(item.row.LAST_USED_AT),
      },
    ],
    []
  );

  // DataTable과 동일한 정렬 순서를 엑셀에도 적용
  const exportRows = useMemo(
    () => sortRowsBy(filteredRows, columns, sortState),
    [filteredRows, columns, sortState]
  );

  const excelColumns: ExcelColumn<CouponCodeRow>[] = useMemo(
    () => [
      { header: '번호', value: (_item, index) => exportRows.length - index },
      { header: '쿠폰 번호', value: (item) => item.row.COUPON_CODE },
      {
        header: '코드 상태',
        value: (item) => CODE_STATUS_LABEL[item.row.CODE_STATUS],
      },
      {
        header: '발급 사용자명',
        value: (item) => displaySnapshotName(item.row.USER_NAME),
      },
      {
        header: '사용자 발급 시각',
        value: (item) => fmtDateTime(item.row.ISSUED_DATE),
      },
      { header: '사용 횟수', value: (item) => item.row.USE_COUNT },
      {
        header: '최근 사용 시각',
        value: (item) => fmtDateTime(item.row.LAST_USED_AT),
      },
    ],
    [exportRows.length]
  );

  const conditions = useMemo(() => {
    const statusLabel =
      statusFilter === 'all' ? null : CODE_STATUS_LABEL[statusFilter];
    return buildConditions([
      ['쿠폰명', coupon?.COUPON_NAME_KR ?? null],
      ['코드 상태', statusLabel],
    ]);
  }, [coupon?.COUPON_NAME_KR, statusFilter]);

  if (!coupon) {
    return null;
  }

  const isCommon = coupon.ISSUE_TYPE === 'common';

  return (
    <PagePanel
      title={`${coupon.COUPON_NAME_KR} — 업체 제공 코드 관리`}
      privacy
    >
      <div className="coupon-log-info">
        <p className="coupon-log-info-main">
          제휴처:{' '}
          <PartnerNameText partner={couponPartner} contentsMap={contentsMap} />
          {` | ${
            isCommon
              ? '공통 발행(무제한) 쿠폰 발급/사용 이력'
              : '개별 발행(1인 1매) 쿠폰 발급/사용 이력'
          }`}
        </p>
        <p className="coupon-log-info-desc">
          {isCommon ? COMMON_ISSUE_DESC : INDIVIDUAL_ISSUE_DESC}
        </p>
      </div>

      <h3 className="coupon-log-subtitle">
        <span className="coupon-log-subtitle-icon" aria-hidden="true">
          ○
        </span>
        <span>코드 발급 현황</span>
      </h3>

      <div className="coupon-log-toolbar">
        <span className="coupon-log-stats">
          {`발급 회원 ${fmtNumber(stats.issuedMembers)}명 · 사용 ${fmtNumber(stats.totalUseCount)}회(사용 회원 ${fmtNumber(stats.usedMembers)}명)`}
        </span>
        <div className="coupon-log-controls">
          <Select<CodeStatusFilter>
            aria-label="코드 상태"
            value={statusFilter}
            options={CODE_STATUS_OPTIONS}
            onChange={setStatusFilter}
            style={{ width: 120 }}
          />
          <ExcelButton
            fileBaseName={`업체제공코드_${coupon.COUPONID}`}
            sheetName="업체제공코드"
            screenId="PTN-05"
            columns={excelColumns}
            rows={exportRows}
            conditions={conditions}
          />
        </div>
      </div>

      <DataTable<CouponCodeRow>
        columns={columns}
        rows={filteredRows}
        rowKey={(item) => item.row.CODEID}
        numbered
        defaultSort={DEFAULT_SORT}
        onSortChange={setSortState}
      />

      <FormFooter>
        <Button onClick={onClose}>닫기</Button>
      </FormFooter>

      <MemberInfoModal
        memberId={selectedMemberId}
        open={selectedMemberId !== null}
        onClose={() => setSelectedMemberId(null)}
      />
    </PagePanel>
  );
}
