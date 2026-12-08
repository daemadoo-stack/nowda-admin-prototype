import { useMemo } from 'react';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { fmtRate, fmtStatNumber } from '../statFormat';
import { getSeriesColor } from './palette';

export type DonutChartItem = {
  key: string;
  label: string;
  value: number;
  /** 직접 색 지정 시 우선 적용, 생략 시 muted 여부에 따라 palette.ts에서 선택 */
  color?: string;
  /** true이면 회색(STAT_MUTED) 사용 */
  muted?: boolean;
  /** 현재 필터에 선택된 항목 강조 표시 여부 */
  active?: boolean;
};

export type DonutChartProps = {
  data: readonly DonutChartItem[];
  /** 도넛 영역 높이 px (기본 176, 범례 포함 카드 전체 약 240px) */
  height?: number;
  /** 가운데 합계 위 작은 라벨 (기본 '합계') */
  centerLabel?: string;
  /** 툴팁 단위 (기본 '건') */
  unit?: string;
  /** 조각 · 범례 클릭 콜백(선택) */
  onItemClick?: (item: DonutChartItem) => void;
};

type ResolvedDonutItem = DonutChartItem & {
  resolvedColor: string;
};

type TooltipPayloadEntry = {
  payload?: ResolvedDonutItem;
};

type CustomTooltipProps = {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  total: number;
  unit: string;
};

function DonutTooltip({ active, payload, total, unit }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  return (
    <div className="sta-chart-tooltip">
      {item.label}: <strong>{fmtStatNumber(item.value)}{unit}</strong> ({fmtRate(item.value, total)})
    </div>
  );
}

/**
 * STA-01 공통 도넛 그래프 + 범례 (T44)
 * - 가운데 합계 표시
 * - 조각 또는 범례 클릭 시 onItemClick 호출 (필터 토글용)
 */
export function DonutChart({
  data,
  height = 176,
  centerLabel = '합계',
  unit = '건',
  onItemClick,
}: DonutChartProps) {
  const resolvedItems = useMemo<ResolvedDonutItem[]>(() => {
    let colorIdx = 0;
    return data.map((item) => {
      const resolvedColor =
        item.color ??
        (item.muted ? getSeriesColor(0, true) : getSeriesColor(colorIdx++));
      return { ...item, resolvedColor };
    });
  }, [data]);

  const total = useMemo(
    () => resolvedItems.reduce((acc, item) => acc + item.value, 0),
    [resolvedItems]
  );

  const pieData = useMemo(
    () => resolvedItems.filter((item) => item.value > 0),
    [resolvedItems]
  );

  const outerRadius = Math.max(46, Math.min(72, Math.floor(height / 2) - 12));
  const innerRadius = Math.round(outerRadius * 0.64);
  const clickable = Boolean(onItemClick);

  return (
    <div className="sta-donut-wrap">
      <div className="sta-donut-canvas" style={{ height }}>
        <ResponsiveContainer width="100%" height={height} minWidth={0}>
          <PieChart>
            <Pie
              data={pieData}
              dataKey="value"
              nameKey="label"
              cx="50%"
              cy="50%"
              innerRadius={innerRadius}
              outerRadius={outerRadius}
              paddingAngle={pieData.length > 1 ? 1.5 : 0}
              startAngle={90}
              endAngle={-270}
              stroke="#ffffff"
              strokeWidth={1.5}
              isAnimationActive={false}
              onClick={
                onItemClick
                  ? (_entry, index) => {
                      const target = pieData[index];
                      if (target) onItemClick(target);
                    }
                  : undefined
              }
            >
              {pieData.map((item) => (
                <Cell
                  key={item.key}
                  fill={item.resolvedColor}
                  cursor={clickable ? 'pointer' : 'default'}
                  stroke={item.active ? '#1f2937' : '#ffffff'}
                  strokeWidth={item.active ? 2 : 1.5}
                />
              ))}
            </Pie>
            <Tooltip
              wrapperStyle={{ zIndex: 10, pointerEvents: 'none' }}
              content={<DonutTooltip total={total} unit={unit} />}
            />
          </PieChart>
        </ResponsiveContainer>

        <div className="sta-donut-center">
          <span className="sta-donut-center-label">{centerLabel}</span>
          <span className="sta-donut-center-value">{fmtStatNumber(total)}</span>
        </div>
      </div>

      <div className="sta-donut-legend">
        {resolvedItems.map((item) => {
          const isZero = item.value === 0;
          const rowClass = [
            'sta-donut-legend-item',
            clickable ? 'is-clickable' : '',
            item.active ? 'is-active' : '',
            isZero && !item.active ? 'is-zero' : '',
          ]
            .filter(Boolean)
            .join(' ');

          const content = (
            <>
              <span
                className="sta-donut-legend-dot"
                style={{ backgroundColor: item.resolvedColor }}
                aria-hidden="true"
              />
              <span className="sta-donut-legend-label">{item.label}</span>
              <span className="sta-donut-legend-val">
                {fmtStatNumber(item.value)}
              </span>
              <span className="sta-donut-legend-rate">
                {fmtRate(item.value, total)}
              </span>
            </>
          );

          if (clickable && onItemClick) {
            return (
              <button
                key={item.key}
                type="button"
                className={rowClass}
                aria-pressed={Boolean(item.active)}
                onClick={() => onItemClick(item)}
              >
                {content}
              </button>
            );
          }

          return (
            <div key={item.key} className={rowClass}>
              {content}
            </div>
          );
        })}
      </div>
    </div>
  );
}
