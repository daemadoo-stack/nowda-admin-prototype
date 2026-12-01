import type { ButtonSection } from '../../../../data/pageSchema';
import {
  pickText,
  RenderText,
  SectionShell,
  type BlockRenderProps,
} from './common';

/**
 * 버튼 (button):
 * - PC: 가운데/왼쪽 정렬 버튼
 * - 모바일: 폭 전체 버튼
 * - primary: 파란 채움 / secondary: 파란 테두리
 * - 미리보기에서는 눌러도 아무 데도 이동하지 않음 (외부 호출 금지)
 */
export function ButtonBlock({
  section,
  lang,
  device,
  isPublishLang = true,
}: BlockRenderProps<ButtonSection>) {
  const label = pickText(section.label, lang, isPublishLang, true);

  return (
    <SectionShell section={section} device={device}>
      <div className={`pge-pv-btn-wrap is-${section.align} is-${device}`}>
        <button
          type="button"
          className={`pge-pv-cta is-${section.variant} is-${device}`}
          onClick={(e) => e.preventDefault()}
        >
          <RenderText picked={label} />
        </button>
      </div>
    </SectionShell>
  );
}
