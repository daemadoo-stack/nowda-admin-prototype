import { Button, Col, Row, Table, type TableColumnsType } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import {
  amountMetrics,
  userMetrics,
} from '../../../data/queries/statistics/metrics';
import type {
  AmountMetrics,
  FilteredStatResult,
  UseRow,
  UserMetrics,
} from '../../../data/queries/statistics/types';
import { PartnerLink } from '../PartnerLink';
import { StatCard } from '../StatCard';
import {
  fmtRate,
  fmtStatNumber,
  rateNumber,
  type StatCardExcel,
} from '../statFormat';

export type PartnerSectionProps = {
  filtered: FilteredStatResult;
  metrics: UserMetrics;
  amounts: AmountMetrics;
  onSelectPartner: (partnerName: string) => void;
  onExcludePartner: (partnerId: string) => void;
};

type C14Row = {
  partnerId: string;
  partnerName: string;
  ownerLabel: string;
  categoryText: string;
  uses: number;
  share: number;
  uniqueUsers: number;
  repeatUsers: number;
  reusers: number;
  benefit: number;
  spend: number;
  expected: number;
};

const C14_PAGE_SIZE = 20;

/**
 * STA-01 섹션 ③ 제휴처별 사용수 — 카드 C14 (기획서 6.22.2절 섹션 ③, T46)
 * - 이용자수·2회 이상·재사용자는 그 제휴처 행만으로 계산 (S-05·S-06 제휴처별 규칙)
 * - 합계 행 '총 합계 (n곳)'의 이용자수·2회 이상·재사용자 칸은 전체 지표 (S-04~S-06)
 */
export function PartnerSection({
  filtered,
  metrics,
  amounts,
  onSelectPartner,
  onExcludePartner,
}: PartnerSectionProps) {
  const [page, setPage] = useState(1);
  const hasUses = filtered.useRows.length > 0;

  useEffect(() => {
    setPage(1);
  }, [filtered.useRows]);

  const rows = useMemo<C14Row[]>(() => {
    if (!hasUses) return [];

    const useByPartner = new Map<string, UseRow[]>();
    for (const row of filtered.useRows) {
      const list = useByPartner.get(row.partnerId);
      if (list) list.push(row);
      else useByPartner.set(row.partnerId, [row]);
    }

    // S-06 제휴처별 직전 사용일 탐색용 lookbackRows도 그 제휴처 행만으로 분리
    const lookbackByPartner = new Map<string, UseRow[]>();
    for (const row of filtered.lookbackRows) {
      if (!useByPartner.has(row.partnerId)) continue;
      const list = lookbackByPartner.get(row.partnerId);
      if (list) list.push(row);
      else lookbackByPartner.set(row.partnerId, [row]);
    }

    const totalUses = metrics.uses;
    const list: C14Row[] = [];

    for (const [partnerId, pRows] of useByPartner) {
      const first = pRows[0];
      const pm = userMetrics(pRows, lookbackByPartner.get(partnerId) ?? pRows);
      const pa = amountMetrics(pRows);

      list.push({
        partnerId,
        partnerName: first.partnerName,
        ownerLabel: first.ownerLabel,
        categoryText: first.categoryNames.join(', '),
        uses: pm.uses,
        share: totalUses > 0 ? pm.uses / totalUses : 0,
        uniqueUsers: pm.uniqueUsers,
        repeatUsers: pm.repeatUsers,
        reusers: pm.reusers,
        benefit: pa.benefit,
        spend: pa.spend,
        expected: pa.expected,
      });
    }

    list.sort((a, b) => {
      if (b.uses !== a.uses) return b.uses - a.uses;
      return a.partnerName.localeCompare(b.partnerName, 'ko');
    });

    return list;
  }, [hasUses, filtered.useRows, filtered.lookbackRows, metrics.uses]);

  const columns = useMemo<TableColumnsType<C14Row>>(
    () => [
      {
        title: '제휴처명',
        dataIndex: 'partnerName',
        key: 'partnerName',
        sorter: (a, b) => a.partnerName.localeCompare(b.partnerName, 'ko'),
        render: (_: unknown, r: C14Row) => (
          <div className="sta-partner-cell">
            <PartnerLink name={r.partnerName} onSelect={onSelectPartner} />
            <Button
              size="small"
              className="sta-exclude-btn sta-no-print"
              title={`"${r.partnerName}" 제외할 제휴처에 추가`}
              onClick={() => onExcludePartner(r.partnerId)}
            >
              빼기
            </Button>
          </div>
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
        title: '사용수',
        dataIndex: 'uses',
        key: 'uses',
        align: 'right',
        sorter: (a, b) => a.uses - b.uses,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '비중',
        key: 'share',
        align: 'right',
        sorter: (a, b) => a.share - b.share,
        render: (_: unknown, r: C14Row) => fmtRate(r.uses, metrics.uses),
      },
      {
        title: '이용자수(1인)',
        dataIndex: 'uniqueUsers',
        key: 'uniqueUsers',
        align: 'right',
        sorter: (a, b) => a.uniqueUsers - b.uniqueUsers,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '2회 이상',
        dataIndex: 'repeatUsers',
        key: 'repeatUsers',
        align: 'right',
        sorter: (a, b) => a.repeatUsers - b.repeatUsers,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '재사용자(30일+)',
        dataIndex: 'reusers',
        key: 'reusers',
        align: 'right',
        sorter: (a, b) => a.reusers - b.reusers,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '고객혜택금액(추정)',
        dataIndex: 'benefit',
        key: 'benefit',
        align: 'right',
        sorter: (a, b) => a.benefit - b.benefit,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '소비금액(추정)',
        dataIndex: 'spend',
        key: 'spend',
        align: 'right',
        sorter: (a, b) => a.spend - b.spend,
        render: (v: number) => fmtStatNumber(v),
      },
      {
        title: '예상추정소비금액',
        dataIndex: 'expected',
        key: 'expected',
        align: 'right',
        sorter: (a, b) => a.expected - b.expected,
        render: (v: number) => fmtStatNumber(v),
      },
    ],
    [metrics.uses, onSelectPartner, onExcludePartner]
  );

  const excel = useMemo<StatCardExcel>(() => {
    const header = [
      '제휴처명',
      '공영/민영',
      '카테고리',
      '사용수',
      '비중(%)',
      '이용자수(중복제거)',
      '2회 이상 사용자',
      '재사용자(30일 이상)',
      '고객혜택금액(추정)',
      '소비금액(추정)',
      '예상추정소비금액',
    ];
    if (!hasUses || rows.length === 0) {
      return { sheet: '제휴처별 사용수', header, rows: [] };
    }
    return {
      sheet: '제휴처별 사용수',
      header,
      rows: [
        ...rows.map((r) => [
          r.partnerName,
          r.ownerLabel,
          r.categoryText,
          r.uses,
          rateNumber(r.uses, metrics.uses),
          r.uniqueUsers,
          r.repeatUsers,
          r.reusers,
          r.benefit,
          r.spend,
          r.expected,
        ]),
        [
          `총 합계 (${fmtStatNumber(rows.length)}곳)`,
          '',
          '',
          metrics.uses,
          rateNumber(metrics.uses, metrics.uses),
          metrics.uniqueUsers,
          metrics.repeatUsers,
          metrics.reusers,
          amounts.benefit,
          amounts.spend,
          amounts.expected,
        ],
      ],
    };
  }, [hasUses, rows, metrics, amounts]);

  const maxPage = Math.max(1, Math.ceil(rows.length / C14_PAGE_SIZE));
  const safePage = Math.min(page, maxPage);

  return (
    <div className="sta-section-body">
      <Row gutter={[12, 12]}>
        <Col span={24}>
          <StatCard
            title="제휴처별 사용수"
            sub="제휴처 표시명 기준 · 이름을 누르면 그 제휴처만 보기 · 머리글을 누르면 정렬 · 2회 이상/재사용자는 그 제휴처를 서로 다른 날 다시 쓴 회원"
            excel={excel}
            empty={!hasUses || rows.length === 0}
          >
            <Table<C14Row>
              size="small"
              bordered
              className="sta-table"
              rowKey="partnerId"
              columns={columns}
              dataSource={rows}
              pagination={{
                current: safePage,
                pageSize: C14_PAGE_SIZE,
                showSizeChanger: false,
                size: 'small',
                hideOnSinglePage: true,
                onChange: (next) => setPage(next),
              }}
              scroll={{ x: 'max-content' }}
              summary={() => (
                <Table.Summary fixed>
                  <Table.Summary.Row>
                    <Table.Summary.Cell index={0}>
                      총 합계 ({fmtStatNumber(rows.length)}곳)
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={1} />
                    <Table.Summary.Cell index={2} />
                    <Table.Summary.Cell index={3} align="right">
                      {fmtStatNumber(metrics.uses)}
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={4} align="right">
                      {fmtRate(metrics.uses, metrics.uses)}
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={5} align="right">
                      {fmtStatNumber(metrics.uniqueUsers)}
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={6} align="right">
                      {fmtStatNumber(metrics.repeatUsers)}
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={7} align="right">
                      {fmtStatNumber(metrics.reusers)}
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={8} align="right">
                      {fmtStatNumber(amounts.benefit)}
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={9} align="right">
                      {fmtStatNumber(amounts.spend)}
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={10} align="right">
                      {fmtStatNumber(amounts.expected)}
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
