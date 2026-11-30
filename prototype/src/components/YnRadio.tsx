import { Radio } from 'antd';
import type { RadioChangeEvent } from 'antd';

export type YnRadioProps<T extends string = 'y' | 'n'> = {
  value: T;
  onChange: (value: T) => void;
  upper?: boolean;
  yLabel?: string;
  nLabel?: string;
  disabled?: boolean;
  id?: string;
  'aria-label'?: string;
};

/**
 * Y/N 라디오 부품 (기획서 4.5절 CR-05, 4.6절)
 * - 기본 값 'y'/'n', upper가 true면 'Y'/'N'
 * - 화면 표시는 기본 대문자 'Y'/'N' (또는 yLabel/nLabel)
 */
export function YnRadio<T extends string = 'y' | 'n'>({
  value,
  onChange,
  upper = false,
  yLabel = 'Y',
  nLabel = 'N',
  disabled = false,
  id,
  'aria-label': ariaLabel,
}: YnRadioProps<T>) {
  const yVal = upper ? 'Y' : 'y';
  const nVal = upper ? 'N' : 'n';
  const normalized = value ? (upper ? value.toUpperCase() : value.toLowerCase()) : '';

  const handleChange = (e: RadioChangeEvent) => {
    onChange(e.target.value as T);
  };

  return (
    <Radio.Group
      id={id}
      aria-label={ariaLabel}
      value={normalized}
      onChange={handleChange}
      disabled={disabled}
    >
      <Radio value={yVal}>{yLabel}</Radio>
      <Radio value={nVal}>{nLabel}</Radio>
    </Radio.Group>
  );
}
