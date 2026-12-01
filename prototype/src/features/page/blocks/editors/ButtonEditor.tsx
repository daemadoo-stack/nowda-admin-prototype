import { Radio } from 'antd';
import type { ButtonSection } from '../../../../data/pageSchema';
import type { LinkTarget } from '../../../../data/types';
import { makeErrorDomKey } from '../defs';
import { FieldRow, L10nInput, LinkInput } from '../fields';
import type { BlockEditorProps } from './types';

export function ButtonEditor({
  section,
  lang,
  disabled,
  onChange,
  getError,
}: BlockEditorProps<ButtonSection>) {
  return (
    <div className="sys-form-table">
      <L10nInput
        label="버튼 글자"
        required
        value={section.label}
        lang={lang}
        onChange={(label) => onChange({ ...section, label })}
        maxBytes={100}
        disabled={disabled}
        error={getError('label', lang)}
        errorKey={makeErrorDomKey(section.id, 'label', lang)}
      />
      <LinkInput
        label="링크"
        required
        value={section.url}
        onChange={(url) => onChange({ ...section, url })}
        disabled={disabled}
        help="http://, https:// 또는 사이트 내 경로(/로 시작)를 입력하세요."
        error={getError('url', null)}
        errorKey={makeErrorDomKey(section.id, 'url', null)}
      />
      <FieldRow label="열기 방식">
        <Radio.Group
          aria-label="열기 방식"
          value={section.target}
          disabled={disabled}
          onChange={(e) =>
            onChange({ ...section, target: e.target.value as LinkTarget })
          }
          options={[
            { label: '현재 탭', value: 'current' },
            { label: '새 탭', value: 'new' },
          ]}
        />
      </FieldRow>
      <FieldRow label="모양">
        <Radio.Group
          aria-label="모양"
          value={section.variant}
          disabled={disabled}
          onChange={(e) =>
            onChange({
              ...section,
              variant: e.target.value as 'primary' | 'secondary',
            })
          }
          options={[
            { label: '기본', value: 'primary' },
            { label: '보조', value: 'secondary' },
          ]}
        />
      </FieldRow>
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
    </div>
  );
}
