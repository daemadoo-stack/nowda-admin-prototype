import { InputNumber, Radio } from 'antd';
import { useId } from 'react';
import type { EventListSection } from '../../../../data/pageSchema';
import { makeErrorDomKey } from '../defs';
import {
  FieldRow,
  L10nInput,
  makePositiveIntKeyDown,
  MoreLinkField,
} from '../fields';
import type { BlockEditorProps } from './types';

export function EventListEditor({
  section,
  lang,
  disabled,
  onChange,
  getError,
}: BlockEditorProps<EventListSection>) {
  const countId = useId();
  const countErr = getError('count', null);

  return (
    <div className="sys-form-table">
      <L10nInput
        label="제목"
        required
        value={section.title}
        lang={lang}
        onChange={(title) => onChange({ ...section, title })}
        maxBytes={200}
        disabled={disabled}
        error={getError('title', lang)}
        errorKey={makeErrorDomKey(section.id, 'title', lang)}
      />

      <FieldRow
        label="표시 개수"
        htmlFor={countId}
        help="1~10"
        error={countErr}
        errorKey={makeErrorDomKey(section.id, 'count', null)}
      >
        <InputNumber<number>
          id={countId}
          min={1}
          max={10}
          maxLength={2}
          step={1}
          precision={0}
          changeOnWheel={false}
          style={{ width: 120 }}
          value={section.count}
          disabled={disabled}
          status={countErr ? 'error' : undefined}
          onKeyDown={makePositiveIntKeyDown(10)}
          onChange={(val) => {
            if (typeof val === 'number' && !Number.isNaN(val)) {
              onChange({ ...section, count: val });
            }
          }}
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

      <MoreLinkField
        value={section.more}
        onChange={(more) => onChange({ ...section, more })}
        disabled={disabled}
        error={getError('more.url', null)}
        errorKey={makeErrorDomKey(section.id, 'more.url', null)}
      />
    </div>
  );
}
