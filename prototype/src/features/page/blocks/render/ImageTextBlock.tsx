import { StoredImage } from '../../../../components/StoredImage';
import type { ImageTextSection } from '../../../../data/pageSchema';
import {
  pickPlainText,
  pickText,
  RenderText,
  SectionShell,
  type BlockRenderProps,
} from './common';

/**
 * 이미지+문단 (imageText):
 * - PC: 이미지와 글 좌우 50:50 (imagePosition이 left면 이미지 왼쪽·글 오른쪽, right면 글 왼쪽·이미지 오른쪽)
 * - 모바일: 이미지 위, 글 아래
 */
export function ImageTextBlock({
  section,
  lang,
  device,
  isPublishLang = true,
}: BlockRenderProps<ImageTextSection>) {
  const title = pickText(section.title, lang, isPublishLang, true);
  const body = pickText(section.body, lang, isPublishLang, true);
  const altText = pickPlainText(section.imageAlt, lang, isPublishLang, '이미지');

  const isPc = device === 'pc';

  const imageCol = (
    <div className="pge-pv-imgtext-media">
      <StoredImage
        src={section.image}
        alt={altText}
        width="100%"
        height={isPc ? 340 : 210}
        className="pge-pv-imgtext-img"
      />
    </div>
  );

  const textCol = (
    <div className="pge-pv-imgtext-copy">
      <h2 className="pge-pv-section-title">
        <RenderText picked={title} />
      </h2>
      <p className="pge-pv-imgtext-body">
        <RenderText picked={body} multiline />
      </p>
    </div>
  );

  return (
    <SectionShell section={section} device={device}>
      <div
        className={`pge-pv-imgtext is-${device} is-img-${section.imagePosition}`}
        data-image-position={section.imagePosition}
      >
        {isPc ? (
          section.imagePosition === 'left' ? (
            <>
              {imageCol}
              {textCol}
            </>
          ) : (
            <>
              {textCol}
              {imageCol}
            </>
          )
        ) : (
          <>
            {imageCol}
            {textCol}
          </>
        )}
      </div>
    </SectionShell>
  );
}
