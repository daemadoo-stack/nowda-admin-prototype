import type { QuickLinksSection } from '../../../../data/pageSchema';
import {
  pickText,
  RenderText,
  SectionShell,
  type BlockRenderProps,
} from './common';

/**
 * 바로가기 메뉴 (quickLinks):
 * - PC: 가로 막대에 항목 균등 배치
 * - 모바일: 가로 스크롤 막대
 * - 미리보기에서는 눌러도 이동하지 않음
 */
export function QuickLinksBlock({
  section,
  lang,
  device,
  isPublishLang = true,
}: BlockRenderProps<QuickLinksSection>) {
  return (
    <SectionShell section={section} device={device}>
      <nav
        aria-label="바로가기 메뉴"
        className={`pge-pv-quicklinks is-${device}`}
        style={
          device === 'pc'
            ? {
                gridTemplateColumns: `repeat(${Math.max(section.items.length, 1)}, minmax(0, 1fr))`,
              }
            : undefined
        }
      >
        {section.items.map((item) => {
          const label = pickText(item.label, lang, isPublishLang, true);
          return (
            <button
              key={item.id}
              type="button"
              className={`pge-pv-quicklink-btn is-${device}`}
              onClick={(e) => e.preventDefault()}
            >
              <RenderText picked={label} />
            </button>
          );
        })}
      </nav>
    </SectionShell>
  );
}
