export type RecordIdRowProps = {
  value: string | null | undefined;
  label?: string;
};

/**
 * 폼 맨 위 읽기 전용 ID 행 (기획서 4.5절 R-03, 4.6절)
 * - 값이 없으면 회색 '저장 시 자동 생성'
 */
export function RecordIdRow({ value, label = 'ID' }: RecordIdRowProps) {
  const hasValue = Boolean(value && value.trim());

  return (
    <div className="record-id-row">
      <div className="record-id-label">{label}</div>
      <div className="record-id-value">
        {hasValue ? (
          <span className="mono-text">{value}</span>
        ) : (
          <span className="record-id-placeholder">저장 시 자동 생성</span>
        )}
      </div>
    </div>
  );
}
