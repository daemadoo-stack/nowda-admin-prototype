import { Radio } from 'antd';
import type { QuickLink, QuickLinksSection } from '../../../../data/pageSchema';
import type { LinkTarget } from '../../../../data/types';
import { createQuickLink, makeErrorDomKey } from '../defs';
import { FieldRow, ItemListEditor, L10nInput, LinkInput } from '../fields';
import type { BlockEditorProps } from './types';

export function QuickLinksEditor({
  section,
  lang,
  disabled,
  onChange,
  allocItemId,
  getError,
  errorItemIds,
  forceExpand,
}: BlockEditorProps<QuickLinksSection>) {
  const updateItem = (index: number, patch: Partial<QuickLink>) => {
    const nextItems = section.items.map((it, i) =>
      i === index ? { ...it, ...patch } : it
    );
    onChange({ ...section, items: nextItems });
  };

  return (
    <ItemListEditor
      items={section.items}
      unit="항목"
      min={2}
      max={6}
      disabled={disabled}
      errorItemIds={errorItemIds}
      forceExpand={forceExpand}
      getTitle={(item) => item.label[lang] || item.label.kr || ''}
      onChange={(items) => onChange({ ...section, items })}
      onCreateItem={() => createQuickLink(allocItemId())}
      renderBody={(item, idx) => (
        <div className="sys-form-table">
          <L10nInput
            label="글자"
            required
            value={item.label}
            lang={lang}
            onChange={(label) => updateItem(idx, { label })}
            maxBytes={50}
            disabled={disabled}
            error={getError(`items.${item.id}.label`, lang)}
            errorKey={makeErrorDomKey(
              section.id,
              `items.${item.id}.label`,
              lang
            )}
          />
          <LinkInput
            label="링크"
            required
            value={item.url}
            onChange={(url) => updateItem(idx, { url })}
            disabled={disabled}
            error={getError(`items.${item.id}.url`, null)}
            errorKey={makeErrorDomKey(
              section.id,
              `items.${item.id}.url`,
              null
            )}
          />
          <FieldRow label="열기 방식">
            <Radio.Group
              aria-label="열기 방식"
              value={item.target}
              disabled={disabled}
              onChange={(e) =>
                updateItem(idx, { target: e.target.value as LinkTarget })
              }
              options={[
                { label: '현재 탭', value: 'current' },
                { label: '새 탭', value: 'new' },
              ]}
            />
          </FieldRow>
        </div>
      )}
    />
  );
}
