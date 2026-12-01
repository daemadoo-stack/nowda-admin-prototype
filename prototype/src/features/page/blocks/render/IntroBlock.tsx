import type { IntroSection } from '../../../../data/pageSchema';
import {
  pickText,
  RenderText,
  SectionShell,
  type BlockRenderProps,
} from './common';

/**
 * 소개 문단 (intro):
 * 작은 제목 + 큰 제목 + 본문, 가운데/왼쪽 정렬, 최대 폭 720px
 */
export function IntroBlock({
  section,
  lang,
  device,
  isPublishLang = true,
}: BlockRenderProps<IntroSection>) {
  const eyebrow = pickText(section.eyebrow, lang, isPublishLang, false);
  const title = pickText(section.title, lang, isPublishLang, true);
  const body = pickText(section.body, lang, isPublishLang, true);

  return (
    <SectionShell section={section} device={device}>
      <div className={`pge-pv-intro is-${section.align} is-${device}`}>
        {eyebrow && (
          <p className="pge-pv-intro-eyebrow">
            <RenderText picked={eyebrow} />
          </p>
        )}
        <h2 className="pge-pv-intro-title">
          <RenderText picked={title} />
        </h2>
        <p className="pge-pv-intro-body">
          <RenderText picked={body} multiline />
        </p>
      </div>
    </SectionShell>
  );
}
