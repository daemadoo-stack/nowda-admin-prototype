import { Radio } from 'antd';
import type { NoticeSection } from '../../../../data/pageSchema';
import { makeErrorDomKey } from '../defs';
import { FieldRow, L10nInput, L10nTextArea } from '../fields';
import type { BlockEditorProps } from './types';

export function NoticeEditor({
  section,
  lang,
  disabled,
  onChange,
  getError,
}: BlockEditorProps<NoticeSection>) {
  return (
    <div className="sys-form-table">
      <L10nInput
        label="제목"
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
      <FieldRow label="성격">
        <Radio.Group
          aria-label="성격"
          value={section.tone}
          disabled={disabled}
          onChange={(e) =>
            onChange({ ...section, tone: e.target.value as 'info' | 'warning' })
          }
          options={[
            { label: '안내', value: 'info' },
            { label: '주의', value: 'warning' },
          ]}
        />
      </FieldRow>
    </div>
  );
}
