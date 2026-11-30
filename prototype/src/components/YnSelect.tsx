import { Select } from 'antd';

export type YnSelectValue = 'all' | 'y' | 'n';

export type YnSelectProps = {
  value: YnSelectValue;
  onChange: (value: YnSelectValue) => void;
  allLabel?: string;
};

/**
 * 전체 / Y / N 선택 상자 (기획서 4.6절)
 */
export function YnSelect({
  value,
  onChange,
  allLabel = '전체',
}: YnSelectProps) {
  return (
    <Select<YnSelectValue>
      value={value}
      onChange={onChange}
      style={{ width: 92 }}
      options={[
        { value: 'all', label: allLabel },
        { value: 'y', label: 'Y' },
        { value: 'n', label: 'N' },
      ]}
    />
  );
}
