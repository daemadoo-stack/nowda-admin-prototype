import { useDb } from '../../../../data/db';
import type { PageData, PageSection } from '../../../../data/pageSchema';
import { pageBlockData } from '../../../../data/selectors';
import type { LangCd } from '../../../../data/types';
import { BannerSlideBlock } from './BannerSlideBlock';
import { ButtonBlock } from './ButtonBlock';
import { CardGroupBlock } from './CardGroupBlock';
import type { PreviewDevice } from './common';
import { EventListBlock } from './EventListBlock';
import { IconGridBlock } from './IconGridBlock';
import { ImageTextBlock } from './ImageTextBlock';
import { IntroBlock } from './IntroBlock';
import { LevelCardsBlock } from './LevelCardsBlock';
import { NoticeBlock } from './NoticeBlock';
import { PartnerListBlock } from './PartnerListBlock';
import { QuickLinksBlock } from './QuickLinksBlock';
import { StepCardsBlock } from './StepCardsBlock';
import { TableBlock } from './TableBlock';
import { ThemeListBlock } from './ThemeListBlock';

export type PageRendererProps = {
  data: PageData;
  lang: LangCd;
  device: PreviewDevice;
};

/**
 * PageData + lang + device → 숨긴 섹션(hidden)을 빼고 순서대로 블록 템플릿을 그린다 (T20 §1)
 * - 게시 언어가 아닌 언어는 국문 기준 데이터·문구로 대체
 */
export function PageRenderer({ data, lang, device }: PageRendererProps) {
  const tables = useDb((s) => s.tables);
  const isPublishLang = data.langs.includes(lang);
  const effectiveDataLang: LangCd = isPublishLang ? lang : 'kr';
  const visibleSections = data.sections.filter((sec) => !sec.hidden);

  if (visibleSections.length === 0) {
    return (
      <div className={`pge-pv-root is-${device}`}>
        <div className="pge-pv-empty-page">표시할 섹션이 없습니다.</div>
      </div>
    );
  }

  const renderSection = (section: PageSection) => {
    switch (section.type) {
      case 'intro':
        return (
          <IntroBlock
            key={section.id}
            section={section}
            lang={lang}
            device={device}
            isPublishLang={isPublishLang}
          />
        );
      case 'imageText':
        return (
          <ImageTextBlock
            key={section.id}
            section={section}
            lang={lang}
            device={device}
            isPublishLang={isPublishLang}
          />
        );
      case 'levelCards':
        return (
          <LevelCardsBlock
            key={section.id}
            section={section}
            lang={lang}
            device={device}
            isPublishLang={isPublishLang}
          />
        );
      case 'stepCards':
        return (
          <StepCardsBlock
            key={section.id}
            section={section}
            lang={lang}
            device={device}
            isPublishLang={isPublishLang}
          />
        );
      case 'iconGrid':
        return (
          <IconGridBlock
            key={section.id}
            section={section}
            lang={lang}
            device={device}
            isPublishLang={isPublishLang}
          />
        );
      case 'notice':
        return (
          <NoticeBlock
            key={section.id}
            section={section}
            lang={lang}
            device={device}
            isPublishLang={isPublishLang}
          />
        );
      case 'button':
        return (
          <ButtonBlock
            key={section.id}
            section={section}
            lang={lang}
            device={device}
            isPublishLang={isPublishLang}
          />
        );
      case 'quickLinks':
        return (
          <QuickLinksBlock
            key={section.id}
            section={section}
            lang={lang}
            device={device}
            isPublishLang={isPublishLang}
          />
        );
      case 'table':
        return (
          <TableBlock
            key={section.id}
            section={section}
            lang={lang}
            device={device}
            isPublishLang={isPublishLang}
          />
        );
      case 'cardGroup':
        return (
          <CardGroupBlock
            key={section.id}
            section={section}
            lang={lang}
            device={device}
            isPublishLang={isPublishLang}
          />
        );
      case 'bannerSlide': {
        const banners = pageBlockData(tables, section, effectiveDataLang);
        return (
          <BannerSlideBlock
            key={section.id}
            section={section}
            lang={lang}
            device={device}
            isPublishLang={isPublishLang}
            data={banners}
            tables={tables}
          />
        );
      }
      case 'partnerList': {
        const partners = pageBlockData(tables, section, effectiveDataLang);
        return (
          <PartnerListBlock
            key={section.id}
            section={section}
            lang={lang}
            device={device}
            isPublishLang={isPublishLang}
            data={partners}
            tables={tables}
          />
        );
      }
      case 'eventList': {
        const events = pageBlockData(tables, section, effectiveDataLang);
        return (
          <EventListBlock
            key={section.id}
            section={section}
            lang={lang}
            device={device}
            isPublishLang={isPublishLang}
            data={events}
            tables={tables}
          />
        );
      }
      case 'themeList': {
        const themes = pageBlockData(tables, section, effectiveDataLang);
        return (
          <ThemeListBlock
            key={section.id}
            section={section}
            lang={lang}
            device={device}
            isPublishLang={isPublishLang}
            data={themes}
            tables={tables}
          />
        );
      }
    }
  };

  return (
    <div className={`pge-pv-root is-${device}`} data-preview-device={device}>
      {visibleSections.map((sec) => renderSection(sec))}
    </div>
  );
}
