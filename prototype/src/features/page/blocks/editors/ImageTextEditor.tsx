import { Radio } from 'antd';
import { ImageUpload } from '../../../../components/ImageUpload';
import type { ImageTextSection } from '../../../../data/pageSchema';
import { makeErrorDomKey, PAGE_IMAGE_FORMATS } from '../defs';
import { FieldRow, L10nInput, L10nTextArea } from '../fields';
import type { BlockEditorProps } from './types';

export function ImageTextEditor({
  section,
  lang,
  disabled,
  onChange,
  getError,
}: BlockEditorProps<ImageTextSection>) {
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
      <L10nTextArea
        label="본문"
        required
        rows={4}
        value={section.body}
        lang={lang}
        onChange={(body) => onChange({ ...section, body })}
        maxBytes={2000}
        disabled={disabled}
        help="서식 없는 글로 입력합니다. 줄바꿈은 그대로 표시됩니다."
        error={getError('body', lang)}
        errorKey={makeErrorDomKey(section.id, 'body', lang)}
      />
      <FieldRow
        label="이미지"
        required
        help="모든 언어에 공통으로 표시됩니다. jpg, png, webp, svg (최대 5MB)"
        error={getError('image', null)}
        errorKey={makeErrorDomKey(section.id, 'image', null)}
      >
        <ImageUpload
          value={section.image}
          onChange={(image) => onChange({ ...section, image })}
          accept={PAGE_IMAGE_FORMATS}
          maxSizeMB={5}
          recommend={{ width: 960, height: 640 }}
          disabled={disabled}
          status={getError('image', null) ? 'error' : undefined}
        />
      </FieldRow>
      <L10nInput
        label="대체 글"
        required
        value={section.imageAlt}
        lang={lang}
        onChange={(imageAlt) => onChange({ ...section, imageAlt })}
        maxBytes={200}
        disabled={disabled}
        help="이미지를 설명하는 대체 문구입니다."
        error={getError('imageAlt', lang)}
        errorKey={makeErrorDomKey(section.id, 'imageAlt', lang)}
      />
      <FieldRow label="이미지 위치">
        <Radio.Group
          aria-label="이미지 위치"
          value={section.imagePosition}
          disabled={disabled}
          onChange={(e) =>
            onChange({
              ...section,
              imagePosition: e.target.value as 'left' | 'right',
            })
          }
          options={[
            { label: '왼쪽', value: 'left' },
            { label: '오른쪽', value: 'right' },
          ]}
        />
      </FieldRow>
    </div>
  );
}
