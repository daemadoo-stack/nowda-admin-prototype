import { Col, Row, Table, type TableColumnsType } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import type { FilteredStatResult } from '../../../data/queries/statistics/types';
import { RatioBars, type RatioBarRow } from '../charts/RatioBars';
import { PartnerLink } from '../PartnerLink';
import { StatCard } from '../StatCard';
import {
  fmtRate,
  fmtStatNumber,
  rateNumber,
  type StatCardExcel,
} from '../statFormat';

export type ForeignSectionProps = {
  filtered: FilteredStatResult;
  onSelectPartner: (partnerName: string) => void;
};

type C13Row = {
  partnerId: string;
  partnerName: string;
  categoryText: string;
  ownerLabel: string;
  uses: number;
  domesticUses: number;
  foreignUses: number;
  foreignRate: number;
  domesticUsers: number;
  foreignUsers: number;
};

const C13_PAGE_SIZE = 20;

/**
 * STA-01 섹션 ② 내/외국인 비율 — 카드 C12·C13 (기획서 6.22.2절 섹션 ②, T45)
 */
export function ForeignSection({
  filtered,
  onSelectPartner,
}: ForeignSectionProps) {
  const [c13Page, setC13Page] = useState(1);
  const hasUses = filtered.useRows.length > 0;

  useEffect(() => {
    setC13Page(1);
  }, [filtered.useRows]);

  // C12: 사용(인증) · 가입 내/외국인 집계 (S-07·S-08)
  const summary = useMemo(() => {
    let domesticUses = 0;
    let foreignUses = 0;
    const domesticUserSet = new Set<string>();
    const foreignUserSet = new Set<string>();

    for (const row of filtered.useRows) {
      if (row.frgnYn === 'Y') {
        foreignUses += 1;
        if (row.memberId) foreignUserSet.add(row.memberId);
      } else {
        domesticUses += 1;
        if (row.memberId) domesticUserSet.add(row.memberId);
      }
    }

    let domesticJoins = 0;
    let foreignJoins = 0;
    for (const row of filtered.joinRows) {
      if (row.frgnYn === 'Y') foreignJoins += 1;
      else domesticJoins += 1;
    }

    const totalUses = domesticUses + foreignUses;
    const domesticUsers = domesticUserSet.size;
    const foreignUsers = foreignUserSet.size;
    const totalUsers = domesticUsers + foreignUsers;
    const totalJoins = domesticJoins + foreignJoins;

    const perUserForeign =
      foreignUsers > 0 ? foreignUses / foreignUsers : null;
    const perUserDomestic =
      domesticUsers > 0 ? domesticUses / domesticUsers : null;

    return {
      domesticUses,
      foreignUses,
      totalUses,
      domesticUsers,
      foreignUsers,
      totalUsers,
      domesticJoins,
      foreignJoins,
      totalJoins,
      perUserForeign,
      perUserDomestic,
    };
  }, [filtered.useRows, filtered.joinRows]);

  const ratioBarRows = useMemo<RatioBarRow[]>(
    () => [
      {
        key: 'use',
        label: '사용(인증)',
        domestic: summary.domesticUses,
        foreign: summary.foreignUses,
        unit: '건',
      },
      {
        key: 'join',
        label: '가입',
        domestic: summary.domesticJoins,
        foreign: summary.foreignJoins,
        unit: '명',
      },
    ],
    [
      summary.domesticUses,
      summary.foreignUses,
      summary.domesticJoins,
      summary.foreignJoins,
    ]
  );

  const c12Excel = useMemo<StatCardExcel>(() => {
    const header = [
      '구분',
      '사용수',
      '순사용자',
      '1인당 사용(회)',
      '가입자수',
    ];
    if (!hasUses) {
      return { sheet: '내/외국인 사용 비율', header, rows: [] };
    }
    return {
      sheet: '내/외국인 사용 비율',
      header,
      rows: [
        [
          '내국인',
          summary.domesticUses,
          summary.domesticUsers,
          summary.perUserDomestic !== null
            ? Number(summary.perUserDomestic.toFixed(1))
            : null,
          summary.domesticJoins,
        ],
        [
          '외국인',
          summary.foreignUses,
          summary.foreignUsers,
          summary.perUserForeign !== null
            ? Number(summary.perUserForeign.toFixed(1))
            : null,
          summary.foreignJoins,
        ],
      ],
    };
  }, [hasUses, summary]);

  // C13: 제휴처별 내/외국인 (외국인 사용수 순)
  const c13Rows = useMemo<C13Row[]>(() => {
    if (!hasUses) return [];

    type Acc = {
      partnerId: string;
      partnerName: string;
      categoryText: string;
      ownerLabel: string;
      domesticUses: number;
      foreignUses: number;
      domesticMembers: Set<string>;
      foreignMembers: Set<string>;
    };

    const map = new Map<string, Acc>();
    for (const row of filtered.useRows) {
      let acc = map.get(row.partnerId);
      if (!acc) {
        acc = {
          partnerId: row.partnerId,
          partnerName: row.partnerName,
          categoryText: row.categoryNames.join(', '),
          ownerLabel: row.ownerLabel,
          domesticUses: 0,
          foreignUses: 0,
          domesticMembers: new Set<string>(),
          foreignMembers: new Set<string>(),
        };
        map.set(row.partnerId, acc);
      }

      if (row.frgnYn === 'Y') {
        acc.foreignUses += 1;
        if (row.memberId) acc.foreignMembers.add(row.memberId);
      } else {
        acc.domesticUses += 1;
        if (row.memberId) acc.domesticMembers.add(row.memberId);
      }
    }

    const list: C13Row[] = Array.from(map.values()).map((acc) => {
      const uses = acc.domesticUses + acc.foreignUses;
      return {
        partnerId: acc.partnerId,
        partnerName: acc.partnerName,
        categoryText: acc.categoryText,
        ownerLabel: acc.ownerLabel,
        uses,
        domesticUses: acc.domesticUses,
        foreignUses: acc.foreignUses,
        foreignRate: uses > 0 ? acc.foreignUses / uses : -1,
        domesticUsers: acc.domesticMembers.size,
        foreignUsers: acc.foreignMembers.size,
      };
    });

    list.sort((a, b) => {
      if (b.foreignUses !== a.foreignUses) return b.foreignUses - a.foreignUses;
      if (b.uses !== a.uses) return b.uses - a.uses;
      return a.partnerName.localeCompare(b.partnerName, 'ko');
    });

    return list;
  }, [hasUses, filtered.useRows]);

  const c13Columns = useMemo<TableColumnsType<C13Row>>(
    () => [
      {
        title: '제휴처명',
        dataIndex: 'partnerName',
        key: 'partnerName',
        sorter: (a, b) => a.partnerName.localeCompare(b.partnerName, 'ko'),
        render: (_: unknown, r: C13Row) => (
          <PartnerLink name={r.partnerName} onSelect={onSelectPartner} />
        ),
      },
      {
        title: '카테고리',
        dataIndex: 'categoryText',
        key: 'categoryText',
        sorter: (a, b) => a.categoryText.localeCompare(b.categoryText, 'ko'),
      },
      {
        title: '공영/민영',
        dataIndex: 'ownerLabel',
        key: 'ownerLabel',
        sorter: (a, b) => a.ownerLabel.localeCompare(b.ownerLabel, 'ko'),
      },
      {
        title: '사용수',
        dataIndex: 'uses',
        key: 'uses',
        align: 'right',
        sorter: (a, b) => a.uses - b.uses,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '내국인',
        dataIndex: 'domesticUses',
        key: 'domesticUses',
        align: 'right',
        sorter: (a, b) => a.domesticUses - b.domesticUses,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '외국인',
        dataIndex: 'foreignUses',
        key: 'foreignUses',
        align: 'right',
        sorter: (a, b) => a.foreignUses - b.foreignUses,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '외국인 비중',
        key: 'foreignRate',
        align: 'right',
        sorter: (a, b) => a.foreignRate - b.foreignRate,
        render: (_: unknown, r: C13Row) =>
          fmtRate(r.foreignUses, r.domesticUses + r.foreignUses),
      },
      {
        title: '내국인 이용자',
        dataIndex: 'domesticUsers',
        key: 'domesticUsers',
        align: 'right',
        sorter: (a, b) => a.domesticUsers - b.domesticUsers,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '외국인 이용자',
        dataIndex: 'foreignUsers',
        key: 'foreignUsers',
        align: 'right',
        sorter: (a, b) => a.foreignUsers - b.foreignUsers,
        render: (v: number) => fmtStatNumber(v),
      },
    ],
    [onSelectPartner]
  );

  const c13Excel = useMemo<StatCardExcel>(() => {
    const header = [
      '제휴처명',
      '카테고리',
      '공영/민영',
      '사용수',
      '내국인 사용수',
      '외국인 사용수',
      '외국인 비중(%)',
      '내국인 이용자수',
      '외국인 이용자수',
    ];
    if (!hasUses || c13Rows.length === 0) {
      return { sheet: '제휴처별 내/외국인', header, rows: [] };
    }
    return {
      sheet: '제휴처별 내/외국인',
      header,
      rows: [
        ...c13Rows.map((r) => [
          r.partnerName,
          r.categoryText,
          r.ownerLabel,
          r.uses,
          r.domesticUses,
          r.foreignUses,
          rateNumber(r.foreignUses, r.domesticUses + r.foreignUses),
          r.domesticUsers,
          r.foreignUsers,
        ]),
        [
          `총 합계 (${fmtStatNumber(c13Rows.length)}곳)`,
          '',
          '',
          summary.totalUses,
          summary.domesticUses,
          summary.foreignUses,
          rateNumber(
            summary.foreignUses,
            summary.domesticUses + summary.foreignUses
          ),
          summary.domesticUsers,
          summary.foreignUsers,
        ],
      ],
    };
  }, [hasUses, c13Rows, summary]);

  const maxPage = Math.max(1, Math.ceil(c13Rows.length / C13_PAGE_SIZE));
  const safeC13Page = Math.min(c13Page, maxPage);

  return (
    <div className="sta-section-body">
      {/* C12 한 줄 */}
      <Row gutter={[12, 12]}>
        <Col span={24}>
          <StatCard
            title="내/외국인 사용 비율"
            sub="외국인 비중 = 외국인 ÷ (내국인 + 외국인) · 위 필터 모두 적용"
            excel={c12Excel}
            empty={!hasUses}
          >
            <div className="sta-mini-stats sta-mini-stats--6">
              <div className="sta-mini-stat">
                <div className="sta-mini-stat-label">외국인 사용 비중</div>
                <div className="sta-mini-stat-value">
                  {fmtRate(summary.foreignUses, summary.totalUses)}
                </div>
                <div className="sta-mini-stat-sub">
                  내·외국인 사용 {fmtStatNumber(summary.totalUses)}건 중
                </div>
              </div>
              <div className="sta-mini-stat">
                <div className="sta-mini-stat-label">외국인 사용수</div>
                <div className="sta-mini-stat-value">
                  {fmtStatNumber(summary.foreignUses)}
                </div>
                <div className="sta-mini-stat-sub">
                  건 · 내국인 {fmtStatNumber(summary.domesticUses)}건
                </div>
              </div>
              <div className="sta-mini-stat">
                <div className="sta-mini-stat-label">외국인 순사용자</div>
                <div className="sta-mini-stat-value">
                  {fmtStatNumber(summary.foreignUsers)}
                </div>
                <div className="sta-mini-stat-sub">
                  명 · 비중 {fmtRate(summary.foreignUsers, summary.totalUsers)}
                </div>
              </div>
              <div className="sta-mini-stat">
                <div className="sta-mini-stat-label">내국인 순사용자</div>
                <div className="sta-mini-stat-value">
                  {fmtStatNumber(summary.domesticUsers)}
                </div>
                <div className="sta-mini-stat-sub">명</div>
              </div>
              <div className="sta-mini-stat">
                <div className="sta-mini-stat-label">1인당 사용(외국인)</div>
                <div className="sta-mini-stat-value">
                  {summary.perUserForeign !== null
                    ? `${summary.perUserForeign.toFixed(1)}회`
                    : '—'}
                </div>
                <div className="sta-mini-stat-sub">
                  내국인{' '}
                  {summary.perUserDomestic !== null
                    ? `${summary.perUserDomestic.toFixed(1)}회`
                    : '—'}
                </div>
              </div>
              <div className="sta-mini-stat">
                <div className="sta-mini-stat-label">외국인 가입 비중</div>
                <div className="sta-mini-stat-value">
                  {fmtRate(summary.foreignJoins, summary.totalJoins)}
                </div>
                <div className="sta-mini-stat-sub">
                  가입 {fmtStatNumber(summary.totalJoins)}명 중{' '}
                  {fmtStatNumber(summary.foreignJoins)}명
                </div>
              </div>
            </div>

            <RatioBars rows={ratioBarRows} />
          </StatCard>
        </Col>
      </Row>

      {/* C13 한 줄 */}
      <Row gutter={[12, 12]}>
        <Col span={24}>
          <StatCard
            title="제휴처별 내/외국인"
            sub="외국인 사용수 순 · 머리글을 누르면 정렬 · 사용이 적은 곳은 비중이 크게 흔들리니 사용수와 함께 보세요"
            excel={c13Excel}
            empty={!hasUses || c13Rows.length === 0}
          >
            <Table<C13Row>
              size="small"
              bordered
              className="sta-table"
              rowKey="partnerId"
              columns={c13Columns}
              dataSource={c13Rows}
              pagination={{
                current: safeC13Page,
                pageSize: C13_PAGE_SIZE,
                showSizeChanger: false,
                size: 'small',
                hideOnSinglePage: true,
                onChange: (page) => setC13Page(page),
              }}
              scroll={{ x: 'max-content' }}
              summary={() => (
                <Table.Summary fixed>
                  <Table.Summary.Row>
                    <Table.Summary.Cell index={0}>
                      총 합계 ({fmtStatNumber(c13Rows.length)}곳)
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={1} />
                    <Table.Summary.Cell index={2} />
                    <Table.Summary.Cell index={3} align="right">
                      {fmtStatNumber(summary.totalUses)}
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={4} align="right">
                      {fmtStatNumber(summary.domesticUses)}
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={5} align="right">
                      {fmtStatNumber(summary.foreignUses)}
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={6} align="right">
                      {fmtRate(
                        summary.foreignUses,
                        summary.domesticUses + summary.foreignUses
                      )}
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={7} align="right">
                      {fmtStatNumber(summary.domesticUsers)}
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={8} align="right">
                      {fmtStatNumber(summary.foreignUsers)}
                    </Table.Summary.Cell>
                  </Table.Summary.Row>
                </Table.Summary>
              )}
            />
          </StatCard>
        </Col>
      </Row>
    </div>
  );
}
