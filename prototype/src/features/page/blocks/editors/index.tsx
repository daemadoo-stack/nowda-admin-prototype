import type { PageSection } from '../../../../data/pageSchema';
import { BannerSlideEditor } from './BannerSlideEditor';
import { ButtonEditor } from './ButtonEditor';
import { CardGroupEditor } from './CardGroupEditor';
import { EventListEditor } from './EventListEditor';
import { IconGridEditor } from './IconGridEditor';
import { ImageTextEditor } from './ImageTextEditor';
import { IntroEditor } from './IntroEditor';
import { LevelCardsEditor } from './LevelCardsEditor';
import { NoticeEditor } from './NoticeEditor';
import { PartnerListEditor } from './PartnerListEditor';
import { QuickLinksEditor } from './QuickLinksEditor';
import { StepCardsEditor } from './StepCardsEditor';
import { TableEditor } from './TableEditor';
import { ThemeListEditor } from './ThemeListEditor';
import type { BlockEditorProps } from './types';

export type { BlockEditorProps };

export function BlockEditorDispatcher(props: BlockEditorProps<PageSection>) {
  const { section, onChange, ...rest } = props;

  switch (section.type) {
    case 'intro':
      return <IntroEditor section={section} onChange={onChange} {...rest} />;
    case 'imageText':
      return <ImageTextEditor section={section} onChange={onChange} {...rest} />;
    case 'levelCards':
      return <LevelCardsEditor section={section} onChange={onChange} {...rest} />;
    case 'stepCards':
      return <StepCardsEditor section={section} onChange={onChange} {...rest} />;
    case 'iconGrid':
      return <IconGridEditor section={section} onChange={onChange} {...rest} />;
    case 'notice':
      return <NoticeEditor section={section} onChange={onChange} {...rest} />;
    case 'button':
      return <ButtonEditor section={section} onChange={onChange} {...rest} />;
    case 'quickLinks':
      return <QuickLinksEditor section={section} onChange={onChange} {...rest} />;
    case 'table':
      return <TableEditor section={section} onChange={onChange} {...rest} />;
    case 'cardGroup':
      return <CardGroupEditor section={section} onChange={onChange} {...rest} />;
    case 'bannerSlide':
      return <BannerSlideEditor section={section} onChange={onChange} {...rest} />;
    case 'partnerList':
      return <PartnerListEditor section={section} onChange={onChange} {...rest} />;
    case 'eventList':
      return <EventListEditor section={section} onChange={onChange} {...rest} />;
    case 'themeList':
      return <ThemeListEditor section={section} onChange={onChange} {...rest} />;
  }
}
