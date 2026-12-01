import { StoredImage } from '../../../../components/StoredImage';
import type { LevelCardsSection } from '../../../../data/pageSchema';
import {
  pickPlainText,
  pickText,
  RenderText,
  SectionShell,
  type BlockRenderProps,
} from './common';

/**
 * 혜택 레벨 카드 (levelCards):
 * - PC: 한 줄에 최대 3장 줄바꿈
 * - 모바일: 세로로 쌓음
 */
export function LevelCardsBlock({
  section,
  lang,
  device,
  isPublishLang = true,
}: BlockRenderProps<LevelCardsSection>) {
  const title = pickText(section.title, lang, isPublishLang, true);
  const desc = pickText(section.description, lang, isPublishLang, false);
  const pcCols = Math.min(Math.max(section.cards.length, 1), 3);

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

      <div
        className={`pge-pv-level-grid is-${device}`}
        style={
          device === 'pc'
            ? { gridTemplateColumns: `repeat(${pcCols}, minmax(0, 1fr))` }
            : { gridTemplateColumns: '1fr' }
        }
      >
        {section.cards.map((card) => {
          const level = pickText(card.level, lang, isPublishLang, true);
          const name = pickText(card.name, lang, isPublishLang, true);
          const condition = pickText(card.condition, lang, isPublishLang, true);
          const benefits = pickText(card.benefits, lang, isPublishLang, true);
          const imgAlt = pickPlainText(card.name, lang, isPublishLang, '레벨 아이콘');

          return (
            <article key={card.id} className="pge-pv-level-card">
              <div className="pge-pv-level-top">
                {card.image && (
                  <div className="pge-pv-level-icon">
                    <StoredImage
                      src={card.image}
                      alt={imgAlt}
                      width={64}
                      height={64}
                    />
                  </div>
                )}
                <div className="pge-pv-level-badge">
                  <RenderText picked={level} />
                </div>
                <h3 className="pge-pv-level-name">
                  <RenderText picked={name} />
                </h3>
                <div className="pge-pv-level-cond">
                  <RenderText picked={condition} />
                </div>
              </div>
              <div className="pge-pv-level-benefits">
                <RenderText picked={benefits} multiline />
              </div>
            </article>
          );
        })}
      </div>
    </SectionShell>
  );
}
