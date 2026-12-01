import { InputNumber, Radio } from 'antd';
import { useId } from 'react';
import type { BannerSlideSection } from '../../../../data/pageSchema';
import { makeErrorDomKey } from '../defs';
import { FieldRow, makePositiveIntKeyDown } from '../fields';
import type { BlockEditorProps } from './types';

export function BannerSlideEditor({
  section,
  disabled,
  onChange,
  getError,
}: BlockEditorProps<BannerSlideSection>) {
  const maxCountId = useId();
  const intervalId = useId();
  const maxCountErr = getError('maxCount', null);
  const intervalErr = getError('intervalSec', null);

  return (
    <div className="sys-form-table">
      <FieldRow
        label="최대 개수"
        htmlFor={maxCountId}
        help="비우면 전체, 1~10"
        error={maxCountErr}
        errorKey={makeErrorDomKey(section.id, 'maxCount', null)}
      >
        <InputNumber<number>
          id={maxCountId}
          min={1}
          max={10}
          maxLength={2}
          step={1}
          precision={0}
          changeOnWheel={false}
          placeholder="전체"
          style={{ width: 120 }}
          value={section.maxCount}
          disabled={disabled}
          status={maxCountErr ? 'error' : undefined}
          onKeyDown={makePositiveIntKeyDown(10)}
          onChange={(val) =>
            onChange({
              ...section,
              maxCount: typeof val === 'number' && !Number.isNaN(val) ? val : null,
            })
          }
        />
      </FieldRow>

      <FieldRow label="자동 넘김">
        <Radio.Group
          aria-label="자동 넘김"
          value={section.autoplay}
          disabled={disabled}
          onChange={(e) =>
            onChange({ ...section, autoplay: Boolean(e.target.value) })
          }
          options={[
            { label: '예', value: true },
            { label: '아니오', value: false },
          ]}
        />
      </FieldRow>

      <FieldRow
        label="넘김 간격(초)"
        htmlFor={intervalId}
        help="3~10초"
        error={intervalErr}
        errorKey={makeErrorDomKey(section.id, 'intervalSec', null)}
      >
        <InputNumber<number>
          id={intervalId}
          min={3}
          max={10}
          maxLength={2}
          step={1}
          precision={0}
          changeOnWheel={false}
          style={{ width: 120 }}
          value={section.intervalSec}
          disabled={disabled}
          status={intervalErr ? 'error' : undefined}
          onKeyDown={makePositiveIntKeyDown(10)}
          onChange={(val) => {
            if (typeof val === 'number' && !Number.isNaN(val)) {
              onChange({ ...section, intervalSec: val });
            }
          }}
        />
      </FieldRow>
    </div>
  );
}
