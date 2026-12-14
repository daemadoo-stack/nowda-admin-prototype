import { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart as RechartsLineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fmtStatNumber } from '../statFormat';
import { STAT_AXIS_COLOR, STAT_GRID_COLOR, STAT_PRIMARY } from './palette';

export type LineChartItem = {
  /** 'YYYY-MM-DD' 형식의 날짜 */
  date: string;
  /** X축 표시용 라벨(생략 시 date 자동 단축) */
  label?: string;
  value: number;
};

export type LineChartProps = {
  data: readonly LineChartItem[];
  /** 선 색 (기본 #2d8fd5, 가입 카드는 STAT_JOIN_PRIMARY) */
  color?: string;
  /** 차트 높이 px (기본 240) */
  height?: number;
  /** 툴팁 단위 (기본 '건') */
  unit?: string;
};

type TooltipPayloadEntry = {
  payload?: LineChartItem;
};

type CustomTooltipProps = {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  unit: string;
};

function LineTooltip({ active, payload, unit }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  return (
    <div className="sta-chart-tooltip">
      {item.date}: <strong>{fmtStatNumber(item.value)}{unit}</strong>
    </div>
  );
}

/**
 * STA-01 공통 선 그래프 (일자별 추이, T44)
 * - 기간 안 모든 날짜(사용 0인 날 포함)를 점으로 표시
 * - 마우스를 올리면 '날짜: n건' 형식으로 표시
 */
export function LineChart({
  data,
  color = STAT_PRIMARY,
  height = 240,
  unit = '건',
}: LineChartProps) {
  const spansMultiYear = useMemo(() => {
    if (data.length < 2) return false;
    return data[0].date.slice(0, 4) !== data[data.length - 1].date.slice(0, 4);
  }, [data]);

  const chartData = useMemo(() => [...data], [data]);

  const formatTick = (dateStr: string) => {
    if (dateStr.length !== 10) return dateStr;
    if (data.length <= 10) return dateStr;
    if (spansMultiYear) return dateStr.slice(2); // YY-MM-DD
    return dateStr.slice(5); // MM-DD
  };

  const dotRadius = chartData.length <= 45 ? 2.5 : 1.5;

  return (
    <div
      className="sta-chart-wrap"
      style={{ height }}
      data-point-count={chartData.length}
    >
      <ResponsiveContainer width="100%" height={height} minWidth={0}>
        <RechartsLineChart
          data={chartData}
          margin={{ top: 10, right: 14, left: 4, bottom: 4 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            stroke={STAT_GRID_COLOR}
          />
          <XAxis
            dataKey="date"
            tick={{ fontSize: 11, fill: STAT_AXIS_COLOR }}
            tickLine={false}
            axisLine={{ stroke: STAT_GRID_COLOR }}
            tickFormatter={formatTick}
            minTickGap={28}
            interval="preserveStartEnd"
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 11, fill: STAT_AXIS_COLOR }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: number) => fmtStatNumber(v)}
            width={44}
          />
          <Tooltip
            wrapperStyle={{ zIndex: 10, pointerEvents: 'none' }}
            content={<LineTooltip unit={unit} />}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2}
            dot={{ r: dotRadius, fill: color, strokeWidth: 0 }}
            activeDot={{ r: 4, fill: color, stroke: '#ffffff', strokeWidth: 1.5 }}
            isAnimationActive={false}
          />
        </RechartsLineChart>
      </ResponsiveContainer>
    </div>
  );
}
