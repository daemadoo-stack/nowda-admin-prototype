import { StoredImage } from '../../../../components/StoredImage';
import type { IconGridSection } from '../../../../data/pageSchema';
import {
  pickPlainText,
  pickText,
  RenderText,
  SectionShell,
  type BlockRenderProps,
} from './common';

/**
 * 아이콘 항목 그리드 (iconGrid):
 * - PC: section.columns 열 (3·4·6)
 * - 모바일: 2열
 * - 아이콘 64px · 이름 · 설명
 */
export function IconGridBlock({
  section,
  lang,
  device,
  isPublishLang = true,
}: BlockRenderProps<IconGridSection>) {
  const title = pickText(section.title, lang, isPublishLang, true);
  const desc = pickText(section.description, lang, isPublishLang, false);
  const cols = device === 'pc' ? section.columns : 2;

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
        className={`pge-pv-icon-grid is-${device}`}
        data-columns={cols}
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {section.items.map((item) => {
          const label = pickText(item.label, lang, isPublishLang, true);
          const text = pickText(item.text, lang, isPublishLang, false);
          const alt = pickPlainText(item.label, lang, isPublishLang, '아이콘');

          return (
            <div key={item.id} className="pge-pv-icon-item">
              <div className="pge-pv-icon-thumb">
                <StoredImage src={item.icon} alt={alt} width={64} height={64} />
              </div>
              <div className="pge-pv-icon-label">
                <RenderText picked={label} />
              </div>
              {text && (
                <div className="pge-pv-icon-text">
                  <RenderText picked={text} multiline />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </SectionShell>
  );
}
