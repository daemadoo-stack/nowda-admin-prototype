import type { FilePath, LangCd, LinkTarget } from './types';

/** 언어별 문구. 섹션 구성은 언어 공통, 문구만 언어별. 빈 값은 null */
export type L10n = Record<LangCd, string | null>; // { kr, en, jp, cn, zh }

export type SectionBackground = 'white' | 'tint' | 'dark' | 'yellow' | 'green';

export const SECTION_BACKGROUNDS: readonly SectionBackground[] = [
  'white',
  'tint',
  'dark',
  'yellow',
  'green',
];

export type PageData = {
  schemaVersion: 1;
  langs: LangCd[];              // 게시 언어. 'kr'은 늘 들어 있고 맨 앞
  sections: PageSection[];      // 화면 순서 = 배열 순서
};

export const GENERAL_BLOCK_TYPES = [
  'intro',
  'imageText',
  'levelCards',
  'stepCards',
  'iconGrid',
  'notice',
  'button',
  'quickLinks',
  'table',
  'cardGroup',
] as const;

export const DATA_BLOCK_TYPES = [
  'bannerSlide',
  'partnerList',
  'eventList',
  'themeList',
] as const;

export const BLOCK_TYPES = [
  ...GENERAL_BLOCK_TYPES,
  ...DATA_BLOCK_TYPES,
] as const;

export type BlockType = (typeof BLOCK_TYPES)[number];

type SectionBase = {
  id: string;                   // 'sec_' + 일련번호(페이지 안 유일)
  type: BlockType;
  hidden: boolean;              // true면 미리보기·사용자 페이지에 그리지 않음
  background: SectionBackground; // 섹션 배경(bannerSlide는 'white' 고정)
};

/** 데이터 연결 블록 공통: '전체보기' 링크 */
export type MoreLink = { show: boolean; url: string | null };

export type IntroSection      = SectionBase & { type: 'intro'; eyebrow: L10n; title: L10n; body: L10n; align: 'center' | 'left'; backgroundImage: FilePath | null; backgroundTextTone: 'light' | 'dark' };
export type ImageTextSection  = SectionBase & { type: 'imageText'; title: L10n; body: L10n; image: FilePath | null; imageAlt: L10n; imagePosition: 'left' | 'right' };
export type LevelCard         = { id: string; level: L10n; name: L10n; condition: L10n; benefits: L10n; image: FilePath | null };
export type LevelCardsSection = SectionBase & { type: 'levelCards'; title: L10n; description: L10n; cards: LevelCard[] };
export type StepCard          = { id: string; stepLabel: L10n; title: L10n; body: L10n; note: L10n; image: FilePath | null };
export type StepCardsSection  = SectionBase & { type: 'stepCards'; title: L10n; description: L10n; cards: StepCard[] };
export type IconItem          = { id: string; icon: FilePath | null; label: L10n; text: L10n };
export type IconGridSection   = SectionBase & { type: 'iconGrid'; title: L10n; description: L10n; columns: 3 | 4 | 6; items: IconItem[] };
export type NoticeSection     = SectionBase & { type: 'notice'; title: L10n; body: L10n; tone: 'info' | 'warning' };
export type ButtonSection     = SectionBase & { type: 'button'; label: L10n; url: string; target: LinkTarget; variant: 'primary' | 'secondary'; align: 'center' | 'left' };
export type QuickLink         = { id: string; label: L10n; url: string; target: LinkTarget };
export type QuickLinksSection = SectionBase & { type: 'quickLinks'; items: QuickLink[] };
export type TableRow          = { id: string; cells: L10n[] };   // cells 길이 = headers 길이
export type TableSection      = SectionBase & { type: 'table'; title: L10n; description: L10n; headers: L10n[]; rows: TableRow[]; note: L10n };

export type GroupCard         = { id: string; image: FilePath | null; imageAlt: L10n; title: L10n; body: L10n; buttonLabel: L10n; buttonUrl: string | null; buttonTarget: LinkTarget };
export type CardGroupSection  = SectionBase & { type: 'cardGroup'; title: L10n; description: L10n; columns: 2 | 3; cards: GroupCard[] };

export type BannerSlideSection = SectionBase & { type: 'bannerSlide'; maxCount: number | null; autoplay: boolean; intervalSec: number };
export type PartnerListSection = SectionBase & { type: 'partnerList'; title: L10n; categories: string[]; sort: 'popular' | 'latest'; showSortTabs: boolean; count: number; more: MoreLink };
export type EventListSection   = SectionBase & { type: 'eventList'; title: L10n; count: number; autoplay: boolean; more: MoreLink };
export type ThemeListSection   = SectionBase & { type: 'themeList'; title: L10n; count: number; more: MoreLink };

export type PageSection =
  | IntroSection | ImageTextSection | LevelCardsSection | StepCardsSection | IconGridSection
  | NoticeSection | ButtonSection | QuickLinksSection | TableSection | CardGroupSection
  | BannerSlideSection | PartnerListSection | EventListSection | ThemeListSection;

export function emptyL10n(): L10n {
  return { kr: null, en: null, jp: null, cn: null, zh: null };
}
