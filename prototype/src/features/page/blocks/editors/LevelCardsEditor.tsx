import { ImageUpload } from '../../../../components/ImageUpload';
import type { LevelCard, LevelCardsSection } from '../../../../data/pageSchema';
import {
  createLevelCard,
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

export function LevelCardsEditor({
  section,
  lang,
  disabled,
  onChange,
  allocItemId,
  getError,
  errorItemIds,
  forceExpand,
}: BlockEditorProps<LevelCardsSection>) {
  const updateCard = (index: number, patch: Partial<LevelCard>) => {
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
        getTitle={(card) => {
          const lv = card.level[lang] || card.level.kr || '';
          const nm = card.name[lang] || card.name.kr || '';
          return [lv, nm].filter(Boolean).join(' · ');
        }}
        onChange={(cards) => onChange({ ...section, cards })}
        onCreateItem={(nextOrderNum) =>
          createLevelCard(allocItemId(), nextOrderNum)
        }
        renderBody={(card, idx) => (
          <div className="sys-form-table">
            <L10nInput
              label="레벨 표시"
              required
              value={card.level}
              lang={lang}
              onChange={(level) => updateCard(idx, { level })}
              maxBytes={50}
              disabled={disabled}
              error={getError(`cards.${card.id}.level`, lang)}
              errorKey={makeErrorDomKey(
                section.id,
                `cards.${card.id}.level`,
                lang
              )}
            />
            <L10nInput
              label="레벨 이름"
              required
              value={card.name}
              lang={lang}
              onChange={(name) => updateCard(idx, { name })}
              maxBytes={100}
              disabled={disabled}
              error={getError(`cards.${card.id}.name`, lang)}
              errorKey={makeErrorDomKey(
                section.id,
                `cards.${card.id}.name`,
                lang
              )}
            />
            <L10nInput
              label="조건"
              required
              value={card.condition}
              lang={lang}
              onChange={(condition) => updateCard(idx, { condition })}
              maxBytes={300}
              disabled={disabled}
              error={getError(`cards.${card.id}.condition`, lang)}
              errorKey={makeErrorDomKey(
                section.id,
                `cards.${card.id}.condition`,
                lang
              )}
            />
            <L10nTextArea
              label="혜택"
              required
              rows={3}
              value={card.benefits}
              lang={lang}
              onChange={(benefits) => updateCard(idx, { benefits })}
              maxBytes={1000}
              disabled={disabled}
              help="줄바꿈으로 혜택 항목을 나눌 수 있습니다."
              error={getError(`cards.${card.id}.benefits`, lang)}
              errorKey={makeErrorDomKey(
                section.id,
                `cards.${card.id}.benefits`,
                lang
              )}
            />
            <FieldRow
              label="아이콘"
              help="언어 공통 이미지. jpg, png, webp, svg (최대 5MB)"
            >
              <ImageUpload
                value={card.image}
                onChange={(image) => updateCard(idx, { image })}
                accept={PAGE_IMAGE_FORMATS}
                maxSizeMB={5}
                recommend={{ width: 240, height: 240 }}
                disabled={disabled}
              />
            </FieldRow>
          </div>
        )}
      />
    </div>
  );
}
