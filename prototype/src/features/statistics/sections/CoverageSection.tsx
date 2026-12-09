import { Col, Row, Segmented, Table, Tag, type TableColumnsType } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { countBy } from '../../../data/queries/statistics/metrics';
import { normalizePartnerQuery } from '../../../data/queries/statistics/prepare';
import type {
  ActiveStatProgram,
  FilteredStatResult,
  StatBase,
  StatFilter,
} from '../../../data/queries/statistics/types';
import { PartnerLink } from '../PartnerLink';
import { StatCard } from '../StatCard';
import { fmtRate, fmtStatNumber, type StatCardExcel } from '../statFormat';

export type CoverageSectionProps = {
  base: StatBase;
  filter: StatFilter;
  filtered: FilteredStatResult;
  activePrograms: readonly ActiveStatProgram[];
  onSelectPartner: (partnerName: string) => void;
};

type CoverageMode = 'none' | 'all';
type CoverageStatus = '인증 있음' | '기간 중 없음' | '한 번도 없음';

type C15Row = {
  partnerId: string;
  partnerName: string;
  ownerLabel: string;
  categoryText: string;
  periodUses: number;
  status: CoverageStatus;
  statusRank: number;
  lastUseDate: string | null;
};

const C15_PAGE_SIZE = 20;

const STATUS_TAG_COLOR: Record<CoverageStatus, string> = {
  '인증 있음': 'green',
  '기간 중 없음': 'orange',
  '한 번도 없음': 'red',
};

/**
 * STA-01 섹션 ④ 제휴처 인증 현황 — 카드 C15 (기획서 6.22.2절 섹션 ④, S-18, T46)
 * - 대상: S-18 오늘 기준 노출 중 제휴처 중 ①-4·①-5·①-9·①-10을 통과한 곳 (①-8이 '참여업체만'이면 참여업체만)
 * - '기간 사용수'는 현재 필터 통과 인증 수, '마지막 인증일'은 전체 집계 대상 인증 기준
 */
export function CoverageSection({
  base,
  filter,
  filtered,
  activePrograms,
  onSelectPartner,
}: CoverageSectionProps) {
  const [mode, setMode] = useState<CoverageMode>('none');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [mode, filter, filtered.useRows]);

  // S-18 오늘 기준 사용자 화면 노출 중 제휴처 (필터 없음 전체)
  const exposedPartners = useMemo(
    () => base.partners.filter((p) => p.isExposedToday),
    [base.partners]
  );

  // 대상 제휴처별 기간 사용수·상태·마지막 인증일 계산
  const targetRows = useMemo<C15Row[]>(() => {
    const ownerSet = new Set(filter.ownerTypes);
    const categorySet = new Set(filter.categories);
    const excludeSet = new Set(filter.excludes);
    const trimmedQ = filter.q.trim();
    const normQ = trimmedQ ? normalizePartnerQuery(trimmedQ) : '';

    const inProgram =
      filter.program?.mode === 'in'
        ? activePrograms.find((p) => p.programId === filter.program!.programId) ??
          null
        : null;

    const periodUseCounts = countBy(filtered.useRows, (r) => r.partnerId);

    const list: C15Row[] = [];
    for (const p of exposedPartners) {
      if (ownerSet.size > 0 && !ownerSet.has(p.ownerType)) continue;
      if (
        categorySet.size > 0 &&
        !p.categories.some((c) => categorySet.has(c))
      ) {
        continue;
      }
      if (normQ && !p.normalizedName.includes(normQ)) continue;
      if (excludeSet.size > 0 && excludeSet.has(p.partnerId)) continue;
      if (inProgram && !inProgram.partnerStartMap.has(p.partnerId)) continue;

      const periodUses = periodUseCounts.get(p.partnerId) ?? 0;
      const lastUseDate = p.lastUseDate;

      let status: CoverageStatus;
      let statusRank: number;
      if (periodUses > 0) {
        status = '인증 있음';
        statusRank = 2;
      } else if (lastUseDate !== null) {
        status = '기간 중 없음';
        statusRank = 1;
      } else {
        status = '한 번도 없음';
        statusRank = 0;
      }

      list.push({
        partnerId: p.partnerId,
        partnerName: p.name,
        ownerLabel: p.ownerLabel,
        categoryText: p.categoryNames.join(', '),
        periodUses,
        status,
        statusRank,
        lastUseDate,
      });
    }

    return list;
  }, [
    exposedPartners,
    filter.ownerTypes,
    filter.categories,
    filter.q,
    filter.excludes,
    filter.program,
    activePrograms,
    filtered.useRows,
  ]);

  const totalExposedCount = exposedPartners.length;
  const targetCount = targetRows.length;

  const { hasUseCount, noUseCount, neverUsedCount } = useMemo(() => {
    let hasUse = 0;
    let neverUsed = 0;
    for (const r of targetRows) {
      if (r.periodUses > 0) hasUse += 1;
      if (r.lastUseDate === null) neverUsed += 1;
    }
    return {
      hasUseCount: hasUse,
      noUseCount: targetRows.length - hasUse,
      neverUsedCount: neverUsed,
    };
  }, [targetRows]);

  // 전환 상태에 따른 표 행 및 기본 정렬
  // - 인증 없는 곳: 마지막 인증일 오름차순(빈 값 먼저)
  // - 전체: 기간 사용수 내림차순
  const visibleRows = useMemo<C15Row[]>(() => {
    if (mode === 'none') {
      return targetRows
        .filter((r) => r.periodUses === 0)
        .sort((a, b) => {
          const ad = a.lastUseDate ?? '';
          const bd = b.lastUseDate ?? '';
          if (ad !== bd) return ad < bd ? -1 : 1;
          return a.partnerName.localeCompare(b.partnerName, 'ko');
        });
    }

    return targetRows.slice().sort((a, b) => {
      if (b.periodUses !== a.periodUses) return b.periodUses - a.periodUses;
      return a.partnerName.localeCompare(b.partnerName, 'ko');
    });
  }, [mode, targetRows]);

  const columns = useMemo<TableColumnsType<C15Row>>(
    () => [
      {
        title: '제휴처명',
        dataIndex: 'partnerName',
        key: 'partnerName',
        sorter: (a, b) => a.partnerName.localeCompare(b.partnerName, 'ko'),
        render: (_: unknown, r: C15Row) => (
          <PartnerLink
            name={r.partnerName}
            onSelect={onSelectPartner}
            disabled={r.periodUses === 0}
          />
        ),
      },
      {
        title: '공영/민영',
        dataIndex: 'ownerLabel',
        key: 'ownerLabel',
        sorter: (a, b) => a.ownerLabel.localeCompare(b.ownerLabel, 'ko'),
      },
      {
        title: '카테고리',
        dataIndex: 'categoryText',
        key: 'categoryText',
        sorter: (a, b) => a.categoryText.localeCompare(b.categoryText, 'ko'),
      },
      {
        title: '기간 사용수',
        dataIndex: 'periodUses',
        key: 'periodUses',
        align: 'right',
        sorter: (a, b) => a.periodUses - b.periodUses,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '상태',
        dataIndex: 'status',
        key: 'status',
        sorter: (a, b) => a.statusRank - b.statusRank,
        render: (status: CoverageStatus) => (
          <Tag color={STATUS_TAG_COLOR[status]} className="sta-coverage-tag">
            {status}
          </Tag>
        ),
      },
      {
        title: '마지막 인증일',
        dataIndex: 'lastUseDate',
        key: 'lastUseDate',
        align: 'right',
        sorter: (a, b) => {
          const ad = a.lastUseDate ?? '';
          const bd = b.lastUseDate ?? '';
          return ad < bd ? -1 : ad > bd ? 1 : 0;
        },
        render: (v: string | null) => v ?? '-',
      },
    ],
    [onSelectPartner]
  );

  const excel = useMemo<StatCardExcel>(() => {
    const header = [
      '제휴처명',
      '공영/민영',
      '카테고리',
      '기간 사용수',
      '상태',
      '마지막 인증일',
    ];
    return {
      sheet: '제휴처 인증 현황',
      header,
      rows: visibleRows.map((r) => [
        r.partnerName,
        r.ownerLabel,
        r.categoryText,
        r.periodUses,
        r.status,
        r.lastUseDate,
      ]),
    };
  }, [visibleRows]);

  const sub = `사용자 화면 노출 중 제휴처(오늘 기준) ${fmtStatNumber(totalExposedCount)}곳 · 위쪽 필터(기간·공영/민영·카테고리·제휴처명·내외국인·2단계 기준)를 따름 · 마지막 인증일은 전체 자료 기준`;

  const maxPage = Math.max(1, Math.ceil(visibleRows.length / C15_PAGE_SIZE));
  const safePage = Math.min(page, maxPage);

  return (
    <div className="sta-section-body">
      <Row gutter={[12, 12]}>
        <Col span={24}>
          <StatCard
            title="제휴처 인증 현황"
            sub={sub}
            extra={
              <Segmented<CoverageMode>
                size="small"
                aria-label="인증 없는 곳 또는 전체 보기 전환"
                value={mode}
                onChange={setMode}
                options={[
                  { label: '인증 없는 곳', value: 'none' },
                  { label: '전체', value: 'all' },
                ]}
              />
            }
            excel={excel}
            empty={targetCount === 0}
          >
            <div className="sta-mini-stats sta-mini-stats--4">
              <div className="sta-mini-stat">
                <div className="sta-mini-stat-label">노출 중 제휴처</div>
                <div className="sta-mini-stat-value">
                  {fmtStatNumber(targetCount)}곳
                </div>
                <div className="sta-mini-stat-sub">
                  {targetCount < totalExposedCount
                    ? `필터 적용 (전체 ${fmtStatNumber(totalExposedCount)}곳)`
                    : '오늘 기준'}
                </div>
              </div>
              <div className="sta-mini-stat">
                <div className="sta-mini-stat-label">기간 중 인증 있음</div>
                <div className="sta-mini-stat-value">
                  {fmtStatNumber(hasUseCount)}곳
                </div>
                <div className="sta-mini-stat-sub">
                  {fmtRate(hasUseCount, targetCount)}
                </div>
              </div>
              <div className="sta-mini-stat">
                <div className="sta-mini-stat-label">기간 중 인증 없음</div>
                <div className="sta-mini-stat-value">
                  {fmtStatNumber(noUseCount)}곳
                </div>
                <div className="sta-mini-stat-sub">
                  {fmtRate(noUseCount, targetCount)}
                </div>
              </div>
              <div className="sta-mini-stat">
                <div className="sta-mini-stat-label">한 번도 인증 없음</div>
                <div className="sta-mini-stat-value">
                  {fmtStatNumber(neverUsedCount)}곳
                </div>
                <div className="sta-mini-stat-sub">전체 자료 기준</div>
              </div>
            </div>

            <Table<C15Row>
              key={mode}
              size="small"
              bordered
              className="sta-table"
              rowKey="partnerId"
              columns={columns}
              dataSource={visibleRows}
              locale={{
                emptyText:
                  mode === 'none'
                    ? '기간 중 인증 없는 제휴처가 없습니다.'
                    : '조건에 맞는 자료가 없습니다.',
              }}
              pagination={{
                current: safePage,
                pageSize: C15_PAGE_SIZE,
                showSizeChanger: false,
                size: 'small',
                hideOnSinglePage: true,
                onChange: (next) => setPage(next),
              }}
              scroll={{ x: 'max-content' }}
            />
          </StatCard>
        </Col>
      </Row>
    </div>
  );
}
