import { useMemo } from 'react';
import { fmtRate, fmtStatNumber } from '../statFormat';
import { STAT_MUTED, STAT_PRIMARY } from './palette';

export type BarListItem = {
  key: string;
  label: string;
  value: number;
  /** true이면 회색(STAT_MUTED) 막대 */
  muted?: boolean;
  /** 직접 색 지정 시 우선 적용 */
  color?: string;
  /** 현재 필터에 선택된 항목 강조 표시 여부 */
  active?: boolean;
};

export type BarListProps = {
  data: readonly BarListItem[];
  /** 기본 막대 색 (기본 #2d8fd5, 가입 카드는 STAT_JOIN_PRIMARY) */
  color?: string;
  /** 비율 계산 분모 (생략 시 항목 value 합계) */
  total?: number;
  /** 툴팁(title) 단위 (기본 '건') */
  unit?: string;
  /** 항목 클릭 콜백(선택) */
  onItemClick?: (item: BarListItem) => void;
  /** 항목이 많을 때 최대 높이 스크롤(선택) */
  maxHeight?: number;
};

/**
 * STA-01 공통 가로 막대 목록 (라벨 · 막대 · 값 · 비율, T44)
 * - muted 항목은 회색(STAT_MUTED)으로 표시
 * - onItemClick 지정 시 항목 전체를 버튼으로 클릭 가능(필터 토글)
 */
export function BarList({
  data,
  color = STAT_PRIMARY,
  total,
  unit = '건',
  onItemClick,
  maxHeight,
}: BarListProps) {
  const { maxValue, denominator } = useMemo(() => {
    let maxVal = 0;
    let sum = 0;
    for (const item of data) {
      if (item.value > maxVal) maxVal = item.value;
      sum += item.value;
    }
    return {
      maxValue: maxVal,
      denominator: total !== undefined ? total : sum,
    };
  }, [data, total]);

  const clickable = Boolean(onItemClick);

  return (
    <div
      className="sta-bar-list"
      style={maxHeight ? { maxHeight, overflowY: 'auto' } : undefined}
    >
      {data.map((item) => {
        const barColor = item.color ?? (item.muted ? STAT_MUTED : color);
        const pctWidth =
          maxValue > 0 && item.value > 0
            ? Math.max((item.value / maxValue) * 100, 2)
            : 0;
        const rateStr = fmtRate(item.value, denominator);
        const rowClass = [
          'sta-bar-row',
          clickable ? 'is-clickable' : '',
          item.active ? 'is-active' : '',
          item.muted ? 'is-muted' : '',
        ]
          .filter(Boolean)
          .join(' ');
        const tooltipText = `${item.label}: ${fmtStatNumber(item.value)}${unit} (${rateStr})`;

        const content = (
          <>
            <span className="sta-bar-label" title={item.label}>
              {item.label}
            </span>
            <span className="sta-bar-track" aria-hidden="true">
              <span
                className="sta-bar-fill"
                style={{
                  width: `${pctWidth}%`,
                  backgroundColor: barColor,
                }}
              />
            </span>
            <span className="sta-bar-value">{fmtStatNumber(item.value)}</span>
            <span className="sta-bar-rate">{rateStr}</span>
          </>
        );

        if (clickable && onItemClick) {
          return (
            <button
              key={item.key}
              type="button"
              className={rowClass}
              title={tooltipText}
              aria-pressed={Boolean(item.active)}
              onClick={() => onItemClick(item)}
            >
              {content}
            </button>
          );
        }

        return (
          <div key={item.key} className={rowClass} title={tooltipText}>
            {content}
          </div>
        );
      })}
    </div>
  );
}
