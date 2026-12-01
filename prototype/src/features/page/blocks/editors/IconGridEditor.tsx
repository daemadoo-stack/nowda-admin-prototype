import { Radio } from 'antd';
import { ImageUpload } from '../../../../components/ImageUpload';
import type { IconGridSection, IconItem } from '../../../../data/pageSchema';
import {
  createIconItem,
  makeErrorDomKey,
  PAGE_IMAGE_FORMATS,
} from '../defs';
import {
  FieldRow,
  ItemListEditor,
  L10nInput,
  L10nTextArea,
} from '../fields';
import type { BlockEditorProps } from './types';

export function IconGridEditor({
  section,
  lang,
  disabled,
  onChange,
  allocItemId,
  getError,
  errorItemIds,
  forceExpand,
}: BlockEditorProps<IconGridSection>) {
  const updateItem = (index: number, patch: Partial<IconItem>) => {
    const nextItems = section.items.map((it, i) =>
      i === index ? { ...it, ...patch } : it
    );
    onChange({ ...section, items: nextItems });
  };

  return (
    <div className="pge-block-editor-stack">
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
        <L10nTextArea
          label="설명"
          rows={2}
          value={section.description}
          lang={lang}
          onChange={(description) => onChange({ ...section, description })}
          maxBytes={500}
          disabled={disabled}
          error={getError('description', lang)}
          errorKey={makeErrorDomKey(section.id, 'description', lang)}
        />
        <FieldRow label="PC 열 수" help="모바일에서는 2열로 자동 배치됩니다.">
          <Radio.Group
            aria-label="PC 열 수"
            value={section.columns}
            disabled={disabled}
            onChange={(e) =>
              onChange({ ...section, columns: e.target.value as 3 | 4 | 6 })
            }
            options={[
              { label: '3열', value: 3 },
              { label: '4열', value: 4 },
              { label: '6열', value: 6 },
            ]}
          />
        </FieldRow>
      </div>

      <ItemListEditor
        items={section.items}
        unit="항목"
        min={1}
        max={24}
        disabled={disabled}
        errorItemIds={errorItemIds}
        forceExpand={forceExpand}
        getTitle={(item) => item.label[lang] || item.label.kr || ''}
        onChange={(items) => onChange({ ...section, items })}
        onCreateItem={() => createIconItem(allocItemId())}
        renderBody={(item, idx) => (
          <div className="sys-form-table">
            <FieldRow
              label="아이콘"
              required
              help="언어 공통 이미지. jpg, png, webp, svg (최대 5MB)"
              error={getError(`items.${item.id}.icon`, null)}
              errorKey={makeErrorDomKey(
                section.id,
                `items.${item.id}.icon`,
                null
              )}
            >
              <ImageUpload
                value={item.icon}
                onChange={(icon) => updateItem(idx, { icon })}
                accept={PAGE_IMAGE_FORMATS}
                maxSizeMB={5}
                recommend={{ width: 160, height: 160 }}
                disabled={disabled}
                status={
                  getError(`items.${item.id}.icon`, null) ? 'error' : undefined
                }
              />
            </FieldRow>
            <L10nInput
              label="이름"
              required
              value={item.label}
              lang={lang}
              onChange={(label) => updateItem(idx, { label })}
              maxBytes={100}
              disabled={disabled}
              error={getError(`items.${item.id}.label`, lang)}
              errorKey={makeErrorDomKey(
                section.id,
                `items.${item.id}.label`,
                lang
              )}
            />
            <L10nInput
              label="설명"
              value={item.text}
              lang={lang}
              onChange={(text) => updateItem(idx, { text })}
              maxBytes={300}
              disabled={disabled}
              error={getError(`items.${item.id}.text`, lang)}
              errorKey={makeErrorDomKey(
                section.id,
                `items.${item.id}.text`,
                lang
              )}
            />
          </div>
        )}
      />
    </div>
  );
}
