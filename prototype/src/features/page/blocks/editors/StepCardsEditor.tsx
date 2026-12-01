import { ImageUpload } from '../../../../components/ImageUpload';
import type { StepCard, StepCardsSection } from '../../../../data/pageSchema';
import {
  createStepCard,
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

export function StepCardsEditor({
  section,
  lang,
  disabled,
  onChange,
  allocItemId,
  getError,
  errorItemIds,
  forceExpand,
}: BlockEditorProps<StepCardsSection>) {
  const updateCard = (index: number, patch: Partial<StepCard>) => {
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
      </div>

      <ItemListEditor
        items={section.cards}
        unit="카드"
        min={1}
        max={6}
        disabled={disabled}
        errorItemIds={errorItemIds}
        forceExpand={forceExpand}
        getTitle={(card) =>
          card.title[lang] ||
          card.title.kr ||
          card.stepLabel[lang] ||
          card.stepLabel.kr ||
          ''
        }
        onChange={(cards) => onChange({ ...section, cards })}
        onCreateItem={(nextOrderNum) =>
          createStepCard(allocItemId(), nextOrderNum)
        }
        renderBody={(card, idx) => (
          <div className="sys-form-table">
            <L10nInput
              label="단계 표시"
              required
              value={card.stepLabel}
              lang={lang}
              onChange={(stepLabel) => updateCard(idx, { stepLabel })}
              maxBytes={50}
              disabled={disabled}
              error={getError(`cards.${card.id}.stepLabel`, lang)}
              errorKey={makeErrorDomKey(
                section.id,
                `cards.${card.id}.stepLabel`,
                lang
              )}
            />
            <L10nInput
              label="제목"
              required
              value={card.title}
              lang={lang}
              onChange={(title) => updateCard(idx, { title })}
              maxBytes={200}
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
              error={getError(`cards.${card.id}.body`, lang)}
              errorKey={makeErrorDomKey(
                section.id,
                `cards.${card.id}.body`,
                lang
              )}
            />
            <L10nInput
              label="주석"
              value={card.note}
              lang={lang}
              onChange={(note) => updateCard(idx, { note })}
              maxBytes={300}
              disabled={disabled}
              error={getError(`cards.${card.id}.note`, lang)}
              errorKey={makeErrorDomKey(
                section.id,
                `cards.${card.id}.note`,
                lang
              )}
            />
            <FieldRow
              label="삽화"
              help="언어 공통 이미지. jpg, png, webp, svg (최대 5MB)"
            >
              <ImageUpload
                value={card.image}
                onChange={(image) => updateCard(idx, { image })}
                accept={PAGE_IMAGE_FORMATS}
                maxSizeMB={5}
                recommend={{ width: 480, height: 360 }}
                disabled={disabled}
              />
            </FieldRow>
          </div>
        )}
      />
    </div>
  );
}
