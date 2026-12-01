import { SearchOutlined } from '@ant-design/icons';
import { Button, Input, Select } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useCallback, useMemo, useState } from 'react';
import { usePerm } from '../../app/permission';
import { getMessageApi } from '../../app/unsaved';
import { DataTable } from '../../components/DataTable';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { ExcelButton, type ExcelColumn } from '../../components/ExcelButton';
import { PagePanel } from '../../components/PagePanel';
import { SearchBar, SearchItem } from '../../components/SearchBar';
import { YnSelect, type YnSelectValue } from '../../components/YnSelect';
import { useDb } from '../../data/db';
import type {
  GoodsType,
  VjDgtBadgeAcquire,
  VjDgtBadgePolicy,
  YN,
} from '../../data/types';
import {
  buildConditions,
  digitsOnly,
  formatDateRangeCondition,
  includesText,
  inDateRange,
  maskPhoneQuery,
  type DateRange,
} from '../../lib/filters';
import { fmtDateTime } from '../../lib/format';
import { maskName } from '../../lib/masking';
import {
  displaySnapshotName,
  displaySnapshotPhone,
  WITHDRAWN_NAME,
} from '../../lib/memberDisplay';

type BadgeAcquireRow = {
  row: VjDgtBadgeAcquire;
  badgeName: string;
  badgeNameRaw: string;
  goodsType: GoodsType;
};

type AppliedTextFilters = {
  badgeName: string;
  userName: string;
  phone: string;
};

const GOODS_RECEIVE_OPTIONS: Array<{ value: YN; label: string }> = [
  { value: 'y', label: 'Y' },
  { value: 'n', label: 'N' },
];

/**
 * BDG-03 배지 획득 통계 (기획서 6.10절, bdg.html BDG-03, T15)
 * - 개인정보 화면(내부망 전용): 사용자명·연락처 마스킹(탈퇴 회원 스냅샷 '탈퇴회원'·'*'는 그대로)
 * - 사용자명 링크 없음(A-10), 획득 이력 추가·삭제 없음
 * - 글자 입력 3개(획득 배지명·사용자명·연락처)는 Enter·[검색]으로 반영, 획득일시·사용여부는 즉시 반영(Q-BDG-06·07)
 * - 상품 미제공 배지(GOODS_TYPE 'none')의 획득 행은 상품수령여부 '-' 표시(Q-BDG-05)
 */
export function BadgeAcquirePage() {
  const perm = usePerm();
  const acquires = useDb((s) => s.tables.VJ_DGT_BADGE_ACQUIRE);
  const policies = useDb((s) => s.tables.VJ_DGT_BADGE_POLICY);
  const update = useDb((s) => s.update);

  const [badgeNameDraft, setBadgeNameDraft] = useState<string>('');
  const [userNameDraft, setUserNameDraft] = useState<string>('');
  const [phoneDraft, setPhoneDraft] = useState<string>('');
  const [phoneError, setPhoneError] = useState<string | null>(null);

  const [appliedText, setAppliedText] = useState<AppliedTextFilters>({
    badgeName: '',
    userName: '',
    phone: '',
  });
  const [dateRange, setDateRange] = useState<DateRange>([null, null]);
  const [useYn, setUseYn] = useState<YnSelectValue>('y');

  const handleSearch = () => {
    const trimmedPhone = phoneDraft.trim();
    // Q-MEM-02: 연락처 검색어에 숫자가 하나도 없으면 검색하지 않고 안내 문구 표시
    if (trimmedPhone !== '' && digitsOnly(trimmedPhone).length === 0) {
      setPhoneError('연락처는 숫자로 입력하세요.');
      return;
    }

    setPhoneError(null);
    setAppliedText({
      badgeName: badgeNameDraft,
      userName: userNameDraft,
      phone: phoneDraft,
    });
  };

  const policyMap = useMemo(
    () => new Map<string, VjDgtBadgePolicy>(policies.map((p) => [p.BADGEID, p])),
    [policies]
  );

  const enrichedSorted = useMemo<BadgeAcquireRow[]>(() => {
    const list: BadgeAcquireRow[] = acquires.map((row) => {
      const policy = policyMap.get(row.BADGEID);
      const rawName = policy?.BADGE_NAME_KR?.trim() ?? '';
      return {
        row,
        badgeName: rawName || '-',
        badgeNameRaw: policy?.BADGE_NAME_KR ?? '',
        goodsType: policy?.GOODS_TYPE ?? 'none',
      };
    });
    // 정렬: ACQUIRE_DATE 내림차순 고정 (동률 시 ACQUIREID 내림차순)
    list.sort(
      (a, b) =>
        b.row.ACQUIRE_DATE.localeCompare(a.row.ACQUIRE_DATE) ||
        b.row.ACQUIREID.localeCompare(a.row.ACQUIREID)
    );
    return list;
  }, [acquires, policyMap]);

  const filteredRows = useMemo(() => {
    const badgeQuery = appliedText.badgeName.trim();
    const userNameQuery = appliedText.userName.trim();
    const phoneDigits = digitsOnly(appliedText.phone.trim());

    return enrichedSorted.filter((item) => {
      const { row, badgeNameRaw } = item;

      if (useYn !== 'all' && row.USEYN !== useYn) return false;
      if (!inDateRange(row.ACQUIRE_DATE, dateRange)) return false;

      if (badgeQuery && !includesText(badgeNameRaw, badgeQuery)) return false;
      if (userNameQuery && !includesText(row.USER_NAME ?? '', userNameQuery)) {
        return false;
      }
      if (phoneDigits && !digitsOnly(row.USER_PHONE).includes(phoneDigits)) {
        return false;
      }

      return true;
    });
  }, [enrichedSorted, appliedText, dateRange, useYn]);

  const handleGoodsReceiveChange = useCallback(
    (acquireId: string, nextValue: YN) => {
      if (!perm.update) return;
      const state = useDb.getState();
      const target = state.tables.VJ_DGT_BADGE_ACQUIRE.find(
        (r) => r.ACQUIREID === acquireId
      );
      if (!target) return;
      const policy = state.tables.VJ_DGT_BADGE_POLICY.find(
        (p) => p.BADGEID === target.BADGEID
      );
      if (!policy || policy.GOODS_TYPE === 'none') return;
      if (target.GOODS_RECEIVEYN === nextValue) return;

      update('VJ_DGT_BADGE_ACQUIRE', acquireId, {
        GOODS_RECEIVEYN: nextValue,
      });
      const label = nextValue === 'y' ? 'Y' : 'N';
      getMessageApi().success(`상품수령여부를 ${label}로 바꿨습니다.`);
    },
    [perm.update, update]
  );

  const columns: ColumnsType<BadgeAcquireRow> = useMemo(
    () => [
      {
        title: '배지명',
        key: 'BADGE_NAME_KR',
        align: 'left',
        render: (_val, item) => item.badgeName,
      },
      {
        title: '사용자명',
        key: 'USER_NAME',
        width: 140,
        align: 'center',
        // A-10: 링크 없음, CR-36: displaySnapshotName으로 '탈퇴회원'은 마스킹 없이 그대로
        render: (_val, item) => (
          <span>{displaySnapshotName(item.row.USER_NAME)}</span>
        ),
      },
      {
        title: '연락처',
        key: 'USER_PHONE',
        width: 150,
        align: 'center',
        // CR-36: displaySnapshotPhone으로 '*'는 마스킹 없이 그대로
        render: (_val, item) => displaySnapshotPhone(item.row.USER_PHONE),
      },
      {
        title: '획득일시',
        key: 'ACQUIRE_DATE',
        width: 160,
        align: 'center',
        render: (_val, item) => fmtDateTime(item.row.ACQUIRE_DATE),
      },
      {
        title: '상품수령여부',
        key: 'GOODS_RECEIVEYN',
        width: 120,
        align: 'center',
        render: (_val, item) => {
          // Q-BDG-05: 상품 미제공 배지(GOODS_TYPE 'none')는 '-' 표시, 변경 불가
          if (item.goodsType === 'none') {
            return '-';
          }
          return (
            <Select<YN>
              size="small"
              aria-label="상품수령여부"
              value={item.row.GOODS_RECEIVEYN}
              options={GOODS_RECEIVE_OPTIONS}
              disabled={!perm.update}
              style={{ width: 80 }}
              onChange={(nextVal) =>
                handleGoodsReceiveChange(item.row.ACQUIREID, nextVal)
              }
            />
          );
        },
      },
    ],
    [perm.update, handleGoodsReceiveChange]
  );

  const excelColumns: ExcelColumn<BadgeAcquireRow>[] = useMemo(
    () => [
      { header: '번호', value: (_item, index) => filteredRows.length - index },
      { header: '배지명', value: (item) => item.badgeName },
      {
        header: '사용자명',
        value: (item) => displaySnapshotName(item.row.USER_NAME),
      },
      {
        header: '연락처',
        value: (item) => displaySnapshotPhone(item.row.USER_PHONE),
      },
      {
        header: '획득일시',
        value: (item) => fmtDateTime(item.row.ACQUIRE_DATE),
      },
      {
        header: '상품수령여부',
        value: (item) =>
          item.goodsType === 'none'
            ? '-'
            : item.row.GOODS_RECEIVEYN === 'y'
              ? 'Y'
              : 'N',
      },
    ],
    [filteredRows.length]
  );

  const conditions = useMemo(() => {
    const trimmedBadge = appliedText.badgeName.trim();
    const trimmedUserName = appliedText.userName.trim();
    const trimmedPhone = appliedText.phone.trim();

    const pairs: Array<[string, string | null]> = [
      ['획득 배지명', trimmedBadge || null],
      [
        '사용자명',
        trimmedUserName
          ? trimmedUserName === WITHDRAWN_NAME
            ? WITHDRAWN_NAME
            : maskName(trimmedUserName)
          : null,
      ],
      ['연락처', trimmedPhone ? maskPhoneQuery(trimmedPhone) : null],
      ['획득일시', formatDateRangeCondition(dateRange)],
      ['사용여부', useYn === 'y' ? 'Y' : useYn === 'n' ? 'N' : null],
    ];

    return buildConditions(pairs);
  }, [appliedText, dateRange, useYn]);

  return (
    <PagePanel title="배지 획득 통계" privacy>
      <SearchBar>
        <SearchItem label="획득 배지명">
          <Input
            aria-label="획득 배지명"
            value={badgeNameDraft}
            onChange={(e) => setBadgeNameDraft(e.target.value)}
            onPressEnter={handleSearch}
            style={{ width: 140 }}
          />
        </SearchItem>
        <SearchItem label="사용자명">
          <Input
            aria-label="사용자명"
            value={userNameDraft}
            onChange={(e) => setUserNameDraft(e.target.value)}
            onPressEnter={handleSearch}
            style={{ width: 112 }}
          />
        </SearchItem>
        <SearchItem label="연락처">
          <div className="keyword-search-wrap">
            <Input
              aria-label="연락처"
              value={phoneDraft}
              status={phoneError ? 'error' : undefined}
              onChange={(e) => {
                setPhoneDraft(e.target.value);
                if (phoneError) setPhoneError(null);
              }}
              onPressEnter={handleSearch}
              style={{ width: 136 }}
            />
            {phoneError && (
              <div className="keyword-search-error" role="alert">
                {phoneError}
              </div>
            )}
          </div>
        </SearchItem>
        <SearchItem label="획득일시">
          <DateRangeFilter value={dateRange} onChange={setDateRange} />
        </SearchItem>
        <SearchItem label="사용여부">
          <YnSelect value={useYn} onChange={setUseYn} />
        </SearchItem>
        <SearchItem>
          <Button
            type="primary"
            icon={<SearchOutlined />}
            aria-label="검색"
            onClick={handleSearch}
          >
            검색
          </Button>
        </SearchItem>
      </SearchBar>

      <div className="list-action-bar">
        <ExcelButton
          fileBaseName="배지획득"
          screenId="BDG-03"
          columns={excelColumns}
          rows={filteredRows}
          conditions={conditions}
        />
      </div>

      <DataTable<BadgeAcquireRow>
        columns={columns}
        rows={filteredRows}
        rowKey={(item) => item.row.ACQUIREID}
        numbered
      />
    </PagePanel>
  );
}
