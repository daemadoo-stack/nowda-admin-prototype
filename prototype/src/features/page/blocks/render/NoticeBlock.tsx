import type { NoticeSection } from '../../../../data/pageSchema';
import {
  pickText,
  RenderText,
  SectionShell,
  type BlockRenderProps,
} from './common';

/**
 * 안내 박스 (notice):
 * - 안내(info) = 옅은 파랑 상자, 주의(warning) = 옅은 노랑 상자
 * - 제목 굵게(선택), 본문(필수, 줄바꿈 유지)
 */
export function NoticeBlock({
  section,
  lang,
  device,
  isPublishLang = true,
}: BlockRenderProps<NoticeSection>) {
  const title = pickText(section.title, lang, isPublishLang, false);
  const body = pickText(section.body, lang, isPublishLang, true);

  return (
    <SectionShell section={section} device={device}>
      <div className={`pge-pv-notice is-${section.tone} is-${device}`}>
        {title && (
          <div className="pge-pv-notice-title">
            <RenderText picked={title} />
          </div>
        )}
        <div className="pge-pv-notice-body">
          <RenderText picked={body} multiline />
        </div>
      </div>
    </SectionShell>
  );
}
