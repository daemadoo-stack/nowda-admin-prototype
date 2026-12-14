import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fmtRate, fmtStatNumber } from '../statFormat';
import { STAT_AXIS_COLOR, STAT_GRID_COLOR, STAT_PRIMARY } from './palette';

export type ColumnChartItem = {
  key: string;
  /** X축에 표시할 라벨 */
  label: string;
  /** 툴팁에 표시할 라벨 (생략 시 label 사용) */
  tooltipLabel?: string;
  value: number;
};

export type ColumnChartProps = {
  data: readonly ColumnChartItem[];
  /** 막대 색 (기본 #2d8fd5, 가입 카드는 STAT_JOIN_PRIMARY) */
  color?: string;
  /** 차트 높이 px (기본 240) */
  height?: number;
  /** 툴팁 단위 (기본 '건') */
  unit?: string;
  /** 막대 클릭 콜백(선택) */
  onBarClick?: (item: ColumnChartItem) => void;
};

type TooltipPayloadEntry = {
  payload?: ColumnChartItem;
  value?: number;
};

type CustomTooltipProps = {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  total: number;
  unit: string;
};

function ColumnTooltip({ active, payload, total, unit }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  const title = item.tooltipLabel ?? item.label;
  return (
    <div className="sta-chart-tooltip">
      {title}: <strong>{fmtStatNumber(item.value)}{unit}</strong> ({fmtRate(item.value, total)})
    </div>
  );
}

/**
 * STA-01 공통 세로 막대 그래프 (월 · 요일 · 시간대, T44)
 * - 마우스를 올리면 '라벨: n건 (x%)' 형식으로 표시
 * - 인쇄 시 잘림 없이 즉시 다시 그려지도록 isAnimationActive={false} 사용
 */
export function ColumnChart({
  data,
  color = STAT_PRIMARY,
  height = 240,
  unit = '건',
  onBarClick,
}: ColumnChartProps) {
  const total = useMemo(
    () => data.reduce((acc, item) => acc + item.value, 0),
    [data]
  );

  const chartData = useMemo(() => [...data], [data]);

  return (
    <div className="sta-chart-wrap" style={{ height }}>
      <ResponsiveContainer width="100%" height={height} minWidth={0}>
        <BarChart
          data={chartData}
          margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            stroke={STAT_GRID_COLOR}
          />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: STAT_AXIS_COLOR }}
            tickLine={false}
            axisLine={{ stroke: STAT_GRID_COLOR }}
            interval="preserveStartEnd"
            minTickGap={12}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 11, fill: STAT_AXIS_COLOR }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: number) => fmtStatNumber(v)}
            width={48}
          />
          <Tooltip
            cursor={{ fill: 'rgba(45, 143, 213, 0.08)' }}
            wrapperStyle={{ zIndex: 10, pointerEvents: 'none' }}
            content={<ColumnTooltip total={total} unit={unit} />}
          />
          <Bar
            dataKey="value"
            fill={color}
            radius={[3, 3, 0, 0]}
            maxBarSize={44}
            isAnimationActive={false}
            cursor={onBarClick ? 'pointer' : undefined}
            onClick={
              onBarClick
                ? (_entry, index) => {
                    const item = chartData[index];
                    if (item) onBarClick(item);
                  }
                : undefined
            }
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
