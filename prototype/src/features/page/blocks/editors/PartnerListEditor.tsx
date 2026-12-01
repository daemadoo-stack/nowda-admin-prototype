import { Checkbox, InputNumber, Radio } from 'antd';
import { useId, useMemo } from 'react';
import { useDb } from '../../../../data/db';
import type { PartnerListSection } from '../../../../data/pageSchema';
import { activeCodes } from '../../../../data/selectors';
import { makeErrorDomKey } from '../defs';
import {
  FieldRow,
  L10nInput,
  makePositiveIntKeyDown,
  MoreLinkField,
} from '../fields';
import type { BlockEditorProps } from './types';

export function PartnerListEditor({
  section,
  lang,
  disabled,
  onChange,
  getError,
}: BlockEditorProps<PartnerListSection>) {
  const countId = useId();
  const tables = useDb((s) => s.tables);

  const categoryOptions = useMemo(
    () =>
      activeCodes(tables, 'nowdaSpotCategory').map((c) => ({
        label: c.CODE_NAME,
        value: c.CODE,
      })),
    [tables]
  );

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

      <FieldRow label="스팟 분류" help="비우면 전체">
        <Checkbox.Group
          value={section.categories}
          disabled={disabled}
          options={categoryOptions}
          onChange={(checked) =>
            onChange({
              ...section,
              categories: checked.map((v) => String(v)),
            })
          }
        />
      </FieldRow>

      <FieldRow label="정렬" help="인기 = 최근 30일 QR 인증 수 많은 순">
        <Radio.Group
          aria-label="정렬"
          value={section.sort}
          disabled={disabled}
          onChange={(e) =>
            onChange({ ...section, sort: e.target.value as 'popular' | 'latest' })
          }
          options={[
            { label: '인기', value: 'popular' },
            { label: '최신', value: 'latest' },
          ]}
        />
      </FieldRow>

      <FieldRow label="인기·최신 탭 표시">
        <Radio.Group
          aria-label="인기·최신 탭 표시"
          value={section.showSortTabs}
          disabled={disabled}
          onChange={(e) =>
            onChange({ ...section, showSortTabs: Boolean(e.target.value) })
          }
          options={[
            { label: '예', value: true },
            { label: '아니오', value: false },
          ]}
        />
      </FieldRow>

      <FieldRow
        label="표시 개수"
        htmlFor={countId}
        help="4~20"
        error={countErr}
        errorKey={makeErrorDomKey(section.id, 'count', null)}
      >
        <InputNumber<number>
          id={countId}
          min={4}
          max={20}
          maxLength={2}
          step={1}
          precision={0}
          changeOnWheel={false}
          style={{ width: 120 }}
          value={section.count}
          disabled={disabled}
          status={countErr ? 'error' : undefined}
          onKeyDown={makePositiveIntKeyDown(20)}
          onChange={(val) => {
            if (typeof val === 'number' && !Number.isNaN(val)) {
              onChange({ ...section, count: val });
            }
          }}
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
