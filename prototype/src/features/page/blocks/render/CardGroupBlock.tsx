import { StoredImage } from '../../../../components/StoredImage';
import type { CardGroupSection } from '../../../../data/pageSchema';
import {
  pickPlainText,
  pickText,
  RenderText,
  SectionShell,
  type BlockRenderProps,
} from './common';

/**
 * 카드 묶음 (cardGroup):
 * - 제목(가운데) · 설명 · 카드 격자
 * - PC: columns(2·3)대로 열, 카드 = 이미지(있으면 위, 4:3) → 제목(굵게) → 설명(줄바꿈 유지) → 버튼(카드 맨 아래)
 * - 모바일: 1열 세로 쌓기, 버튼은 카드 폭 전체
 * - 버튼은 눌러도 이동하지 않음 (외부 호출 금지, CR-19)
 */
export function CardGroupBlock({
  section,
  lang,
  device,
  isPublishLang = true,
}: BlockRenderProps<CardGroupSection>) {
  const title = pickText(section.title, lang, isPublishLang, true);
  const desc = pickText(section.description, lang, isPublishLang, false);
  const cols = device === 'pc' ? (section.columns === 2 ? 2 : 3) : 1;

  return (
    <SectionShell section={section} device={device}>
      <div className={`pge-pv-head is-${device} is-center`}>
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
        className={`pge-pv-cardgroup is-${device}`}
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {section.cards.map((card) => {
          const cTitle = pickText(card.title, lang, isPublishLang, true);
          const body = pickText(card.body, lang, isPublishLang, true);
          const hasUrl = Boolean(card.buttonUrl && card.buttonUrl.trim());
          const label = pickText(card.buttonLabel, lang, isPublishLang, hasUrl);
          const altText = pickPlainText(card.imageAlt, lang, isPublishLang, '카드 이미지');

          return (
            <article key={card.id} className="pge-pv-cardgroup-card">
              {card.image && (
                <div className="pge-pv-cardgroup-media">
                  <StoredImage
                    src={card.image}
                    alt={altText}
                    width="100%"
                    className="pge-pv-cardgroup-img"
                  />
                </div>
              )}
              <div className="pge-pv-cardgroup-copy">
                <h3 className="pge-pv-cardgroup-title">
                  <RenderText picked={cTitle} />
                </h3>
                <p className="pge-pv-cardgroup-body">
                  <RenderText picked={body} multiline />
                </p>
              </div>
              {label && (
                <div className="pge-pv-cardgroup-action">
                  <button
                    type="button"
                    className={`pge-pv-cta is-primary is-${device} pge-pv-cardgroup-btn`}
                    onClick={(e) => e.preventDefault()}
                  >
                    <RenderText picked={label} />
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </SectionShell>
  );
}
