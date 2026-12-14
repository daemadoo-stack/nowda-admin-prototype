import { Statistic } from 'antd';
import type {
  AmountMetrics,
  UserMetrics,
} from '../../data/queries/statistics/types';
import {
  fmtRate,
  fmtShortMoney,
  fmtStatNumber,
  fmtWon,
} from './statFormat';

export type KpiBarProps = {
  joinCount: number;
  metrics: UserMetrics;
  amounts: AmountMetrics;
  step2Active: boolean;
  step2ExcludedCount: number;
};

type KpiItem = {
  key: string;
  title: string;
  value: string;
  sub: string;
};

/**
 * STA-01 ② 지표 줄 — 7개 핵심 지표 (기획서 6.22.2절 ②, T43)
 */
export function KpiBar({
  joinCount,
  metrics,
  amounts,
  step2Active,
  step2ExcludedCount,
}: KpiBarProps) {
  const useSubBase = `가입자 대비 ${fmtRate(metrics.uses, joinCount)}`;
  const useSub = step2Active
    ? `${useSubBase} · 2단계 제외 ${fmtStatNumber(step2ExcludedCount)}건`
    : useSubBase;

  const items: KpiItem[] = [
    {
      key: 'joins',
      title: '가입자수',
      value: fmtStatNumber(joinCount),
      sub: '기간·내외국인 조건만 적용',
    },
    {
      key: 'uses',
      title: '사용수',
      value: fmtStatNumber(metrics.uses),
      sub: useSub,
    },
    {
      key: 'users',
      title: '이용자수(중복제거)',
      value: fmtStatNumber(metrics.uniqueUsers),
      sub: `가입자 대비 ${fmtRate(metrics.uniqueUsers, joinCount)}`,
    },
    {
      key: 'partners',
      title: '인증 제휴처',
      value: fmtStatNumber(metrics.partnerCount),
      sub: '사용 1건 이상',
    },
    {
      key: 'benefit',
      title: '고객혜택금액(추정)',
      value: fmtShortMoney(amounts.benefit),
      sub: fmtWon(amounts.benefit),
    },
    {
      key: 'spend',
      title: '제휴처 소비금액(추정)',
      value: fmtShortMoney(amounts.spend),
      sub: fmtWon(amounts.spend),
    },
    {
      key: 'expected',
      title: '예상추정소비금액',
      value: fmtShortMoney(amounts.expected),
      sub: `${fmtWon(amounts.expected)} · 동행자 포함`,
    },
  ];

  return (
    <div className="sta-kpi-bar" role="region" aria-label="주요 통계 지표">
      {items.map((item) => (
        <div key={item.key} className="sta-kpi-item">
          <Statistic
            title={item.title}
            value={item.value}
            formatter={(v) => v}
          />
          <div className="sta-kpi-sub">{item.sub}</div>
        </div>
      ))}
    </div>
  );
}
