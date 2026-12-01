import { Fragment } from 'react';
import { StoredImage } from '../../../../components/StoredImage';
import type { StepCardsSection } from '../../../../data/pageSchema';
import {
  pickPlainText,
  pickText,
  RenderText,
  SectionShell,
  type BlockRenderProps,
} from './common';

/**
 * 단계 카드 (stepCards):
 * - PC: 가로 한 줄 + 카드 사이 '→'
 * - 모바일: 세로 쌓음 + 카드 사이 '↓'
 * - 카드: 단계 표시(작은 파란 글자) · 삽화 · 제목 · 설명 · 주석(회색 작은 글자)
 */
export function StepCardsBlock({
  section,
  lang,
  device,
  isPublishLang = true,
}: BlockRenderProps<StepCardsSection>) {
  const title = pickText(section.title, lang, isPublishLang, true);
  const desc = pickText(section.description, lang, isPublishLang, false);
  const isPc = device === 'pc';

  return (
    <SectionShell section={section} device={device}>
      <div className={`pge-pv-head is-${device}`}>
        <h2 className="pge-pv-section-title">
          <RenderText picked={title} />
        </h2>
        {desc && (
          <p className="pge-pv-section-desc">
            <RenderText picked={desc} multiline />
          </p>
        )}
      </div>

      <div className={`pge-pv-step-flow is-${device}`}>
        {section.cards.map((card, idx) => {
          const stepLabel = pickText(card.stepLabel, lang, isPublishLang, true);
          const cardTitle = pickText(card.title, lang, isPublishLang, true);
          const body = pickText(card.body, lang, isPublishLang, true);
          const note = pickText(card.note, lang, isPublishLang, false);
          const imgAlt = pickPlainText(card.title, lang, isPublishLang, '단계 삽화');

          return (
            <Fragment key={card.id}>
              <article className="pge-pv-step-card">
                <div className="pge-pv-step-label">
                  <RenderText picked={stepLabel} />
                </div>
                {card.image && (
                  <div className="pge-pv-step-media">
                    <StoredImage
                      src={card.image}
                      alt={imgAlt}
                      width="100%"
                      height={isPc ? 148 : 152}
                      className="pge-pv-step-img"
                    />
                  </div>
                )}
                <h3 className="pge-pv-step-title">
                  <RenderText picked={cardTitle} />
                </h3>
                <p className="pge-pv-step-body">
                  <RenderText picked={body} multiline />
                </p>
                {note && (
                  <p className="pge-pv-step-note">
                    <RenderText picked={note} multiline />
                  </p>
                )}
              </article>

              {idx < section.cards.length - 1 && (
                <div
                  className={`pge-pv-step-arrow is-${device}`}
                  aria-hidden="true"
                >
                  {isPc ? '→' : '↓'}
                </div>
              )}
            </Fragment>
          );
        })}
      </div>
    </SectionShell>
  );
}
