import { Radio } from 'antd';
import { ImageUpload } from '../../../../components/ImageUpload';
import type { IntroSection } from '../../../../data/pageSchema';
import { makeErrorDomKey, PAGE_IMAGE_FORMATS } from '../defs';
import { FieldRow, L10nInput, L10nTextArea } from '../fields';
import type { BlockEditorProps } from './types';

export function IntroEditor({
  section,
  lang,
  disabled,
  onChange,
  getError,
}: BlockEditorProps<IntroSection>) {
  return (
    <div className="sys-form-table">
      <L10nInput
        label="작은 제목"
        value={section.eyebrow}
        lang={lang}
        onChange={(eyebrow) => onChange({ ...section, eyebrow })}
        maxBytes={100}
        disabled={disabled}
        error={getError('eyebrow', lang)}
        errorKey={makeErrorDomKey(section.id, 'eyebrow', lang)}
      />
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
      <FieldRow label="정렬">
        <Radio.Group
          aria-label="정렬"
          value={section.align}
          disabled={disabled}
          onChange={(e) =>
            onChange({ ...section, align: e.target.value as 'center' | 'left' })
          }
          options={[
            { label: '가운데', value: 'center' },
            { label: '왼쪽', value: 'left' },
          ]}
        />
      </FieldRow>
      <FieldRow
        label="배경 이미지"
        help="넣으면 섹션 전체에 깔리고 글자는 흰색으로 보입니다. 배경 색은 이미지가 없을 때만 보입니다. 모든 언어에 공통입니다. jpg, png, webp, svg (최대 5MB)"
        error={getError('backgroundImage', null)}
        errorKey={makeErrorDomKey(section.id, 'backgroundImage', null)}
      >
        <ImageUpload
          value={section.backgroundImage}
          onChange={(backgroundImage) => onChange({ ...section, backgroundImage })}
          accept={PAGE_IMAGE_FORMATS}
          maxSizeMB={5}
          recommend={{ width: 1920, height: 800 }}
          disabled={disabled}
          status={getError('backgroundImage', null) ? 'error' : undefined}
        />
      </FieldRow>
    </div>
  );
}
