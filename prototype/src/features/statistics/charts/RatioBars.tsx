import { fmtRate, fmtStatNumber } from '../statFormat';
import { STAT_DOMESTIC_COLOR, STAT_FOREIGN_COLOR } from './palette';

export type RatioBarRow = {
  key: string;
  label: string;
  domestic: number;
  foreign: number;
  unit?: string;
};

export type RatioBarsProps = {
  rows: readonly RatioBarRow[];
  domesticLabel?: string;
  foreignLabel?: string;
  domesticColor?: string;
  foreignColor?: string;
};

/**
 * STA-01 내국인·외국인 비율 막대 (기획서 6.22.2절 C12, T45)
 * - 줄마다 내국인·외국인 색을 나눠 표시하고 오른쪽에 외국인 비중을 함께 보인다.
 */
export function RatioBars({
  rows,
  domesticLabel = '내국인',
  foreignLabel = '외국인',
  domesticColor = STAT_DOMESTIC_COLOR,
  foreignColor = STAT_FOREIGN_COLOR,
}: RatioBarsProps) {
  return (
    <div className="sta-ratio-bars">
      <div className="sta-ratio-legend" aria-label="비율 막대 범례">
        <span className="sta-ratio-legend-item">
          <span
            className="sta-ratio-legend-dot"
            style={{ backgroundColor: domesticColor }}
            aria-hidden="true"
          />
          {domesticLabel}
        </span>
        <span className="sta-ratio-legend-item">
          <span
            className="sta-ratio-legend-dot"
            style={{ backgroundColor: foreignColor }}
            aria-hidden="true"
          />
          {foreignLabel}
        </span>
      </div>

      {rows.map((row) => {
        const unit = row.unit ?? '건';
        const total = row.domestic + row.foreign;
        const domesticPct = total > 0 ? (row.domestic / total) * 100 : 0;
        const foreignPct = total > 0 ? (row.foreign / total) * 100 : 0;
        const domesticRate = fmtRate(row.domestic, total);
        const foreignRate = fmtRate(row.foreign, total);
        const title = `${row.label} — ${domesticLabel} ${fmtStatNumber(row.domestic)}${unit} (${domesticRate}) · ${foreignLabel} ${fmtStatNumber(row.foreign)}${unit} (${foreignRate})`;

        return (
          <div key={row.key} className="sta-ratio-row" title={title}>
            <div className="sta-ratio-label">{row.label}</div>

            <div className="sta-ratio-track-wrap">
              <div
                className="sta-ratio-track"
                role="img"
                aria-label={title}
              >
                {row.domestic > 0 && (
                  <span
                    className="sta-ratio-seg sta-ratio-seg--domestic"
                    style={{
                      width: `${domesticPct}%`,
                      backgroundColor: domesticColor,
                    }}
                  >
                    {domesticPct >= 16 && (
                      <span className="sta-ratio-seg-text">
                        {domesticLabel} {domesticRate}
                      </span>
                    )}
                  </span>
                )}
                {row.foreign > 0 && (
                  <span
                    className="sta-ratio-seg sta-ratio-seg--foreign"
                    style={{
                      width: `${foreignPct}%`,
                      backgroundColor: foreignColor,
                    }}
                  >
                    {foreignPct >= 16 && (
                      <span className="sta-ratio-seg-text">
                        {foreignLabel} {foreignRate}
                      </span>
                    )}
                  </span>
                )}
              </div>
              <div className="sta-ratio-detail">
                {domesticLabel} {fmtStatNumber(row.domestic)}
                {unit} · {foreignLabel} {fmtStatNumber(row.foreign)}
                {unit}
              </div>
            </div>

            <div className="sta-ratio-right">
              <span className="sta-ratio-right-label">{foreignLabel} 비중</span>
              <strong className="sta-ratio-right-value">{foreignRate}</strong>
            </div>
          </div>
        );
      })}
    </div>
  );
}
