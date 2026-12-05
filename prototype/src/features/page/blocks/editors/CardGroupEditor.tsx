import { Radio } from 'antd';
import { ImageUpload } from '../../../../components/ImageUpload';
import type {
  CardGroupSection,
  GroupCard,
} from '../../../../data/pageSchema';
import type { LinkTarget } from '../../../../data/types';
import { createGroupCard, makeErrorDomKey, PAGE_IMAGE_FORMATS } from '../defs';
import {
  FieldRow,
  ItemListEditor,
  L10nInput,
  L10nTextArea,
  LinkInput,
} from '../fields';
import type { BlockEditorProps } from './types';

export function CardGroupEditor({
  section,
  lang,
  disabled,
  onChange,
  allocItemId,
  getError,
  errorItemIds,
  forceExpand,
}: BlockEditorProps<CardGroupSection>) {
  const updateCard = (index: number, patch: Partial<GroupCard>) => {
    const nextCards = section.cards.map((c, i) =>
      i === index ? { ...c, ...patch } : c
    );
    onChange({ ...section, cards: nextCards });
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
        <FieldRow label="PC 열 수">
          <Radio.Group
            aria-label="PC 열 수"
            value={section.columns}
            disabled={disabled}
            onChange={(e) =>
              onChange({ ...section, columns: e.target.value as 2 | 3 })
            }
            options={[
              { label: '2열', value: 2 },
              { label: '3열', value: 3 },
            ]}
          />
        </FieldRow>
      </div>

      <ItemListEditor
        items={section.cards}
        unit="카드"
        min={1}
        max={6}
        disabled={disabled}
        errorItemIds={errorItemIds}
        forceExpand={forceExpand}
        getTitle={(card) => card.title[lang] || card.title.kr || ''}
        onChange={(cards) => onChange({ ...section, cards })}
        onCreateItem={() => createGroupCard(allocItemId())}
        renderBody={(card, idx) => (
          <div className="sys-form-table">
            <FieldRow
              label="이미지"
              help="모든 언어에 공통으로 표시됩니다. jpg, png, webp, svg (최대 5MB)"
              error={getError(`cards.${card.id}.image`, null)}
              errorKey={makeErrorDomKey(
                section.id,
                `cards.${card.id}.image`,
                null
              )}
            >
              <ImageUpload
                value={card.image}
                onChange={(image) => updateCard(idx, { image })}
                accept={PAGE_IMAGE_FORMATS}
                maxSizeMB={5}
                recommend={{ width: 480, height: 360 }}
                disabled={disabled}
                status={
                  getError(`cards.${card.id}.image`, null) ? 'error' : undefined
                }
              />
            </FieldRow>
            <L10nInput
              label="대체 글"
              value={card.imageAlt}
              lang={lang}
              onChange={(imageAlt) => updateCard(idx, { imageAlt })}
              maxBytes={200}
              disabled={disabled}
              help="이미지를 설명하는 대체 문구입니다. 이미지가 있으면 게시할 때 필요합니다."
              error={getError(`cards.${card.id}.imageAlt`, lang)}
              errorKey={makeErrorDomKey(
                section.id,
                `cards.${card.id}.imageAlt`,
                lang
              )}
            />
            <L10nInput
              label="카드 제목"
              required
              value={card.title}
              lang={lang}
              onChange={(title) => updateCard(idx, { title })}
              maxBytes={100}
              disabled={disabled}
              error={getError(`cards.${card.id}.title`, lang)}
              errorKey={makeErrorDomKey(
                section.id,
                `cards.${card.id}.title`,
                lang
              )}
            />
            <L10nTextArea
              label="설명"
              required
              rows={3}
              value={card.body}
              lang={lang}
              onChange={(body) => updateCard(idx, { body })}
              maxBytes={1000}
              disabled={disabled}
              help="서식 없는 글로 입력합니다. 줄바꿈은 그대로 표시됩니다."
              error={getError(`cards.${card.id}.body`, lang)}
              errorKey={makeErrorDomKey(
                section.id,
                `cards.${card.id}.body`,
                lang
              )}
            />
            <L10nInput
              label="버튼 글자"
              value={card.buttonLabel}
              lang={lang}
              onChange={(buttonLabel) => updateCard(idx, { buttonLabel })}
              maxBytes={50}
              disabled={disabled}
              help="버튼을 쓰지 않으려면 버튼 글자와 링크를 모두 비우세요."
              error={getError(`cards.${card.id}.buttonLabel`, lang)}
              errorKey={makeErrorDomKey(
                section.id,
                `cards.${card.id}.buttonLabel`,
                lang
              )}
            />
            <LinkInput
              label="버튼 링크"
              value={card.buttonUrl}
              onChange={(buttonUrl) =>
                updateCard(idx, { buttonUrl: buttonUrl === '' ? null : buttonUrl })
              }
              disabled={disabled}
              error={getError(`cards.${card.id}.buttonUrl`, null)}
              errorKey={makeErrorDomKey(
                section.id,
                `cards.${card.id}.buttonUrl`,
                null
              )}
            />
            <FieldRow label="열기 방식">
              <Radio.Group
                aria-label="열기 방식"
                value={card.buttonTarget}
                disabled={disabled}
                onChange={(e) =>
                  updateCard(idx, {
                    buttonTarget: e.target.value as LinkTarget,
                  })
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
    </div>
  );
}
