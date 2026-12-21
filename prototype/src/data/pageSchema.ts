import type { FilePath, LangCd, LinkTarget, YMD } from './types';

/** 언어별 문구. 섹션 구성은 언어 공통, 문구만 언어별. 빈 값은 null */
export type L10n = Record<LangCd, string | null>; // { kr, en, jp, cn, zh }

/** [D-45] 언어별 항목 목록. 다섯 언어 키가 늘 있다(빈 배열 허용). 화면 순서 = 배열 순서 */
export type LangItems<T> = Record<LangCd, T[]>;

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
  'bannerSlide',
  'themeList',
] as const;

export const DATA_BLOCK_TYPES = [
  'partnerList',
  'eventList',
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

/** 데이터 연결 블록·테마여행 목록 공통: '전체보기' 링크 */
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

/** [D-45] 배너 항목. 문구는 그 언어 목록의 언어로 쓴 한 값(L10n 아님) */
export type BannerItem = {
  id: string;                  // 'itm_' + 일련번호(페이지 안에서 유일)
  name: string;                // 배너명, 200바이트, 게시 필수. 빈 값은 ''
  subtitle: string | null;     // 서브타이틀, 200바이트
  image: FilePath | null;      // 배너 이미지, 게시 필수
  startDate: YMD | null;       // 노출 시작일, 게시 필수
  endDate: YMD | null;         // 노출 종료일, 게시 필수
  linkUrl: string | null;      // 링크, 500바이트, http(s):// 또는 /
  linkTarget: LinkTarget;      // 열기 방식
  hidden: boolean;             // true = 숨김
};

/** [D-45] 테마여행 항목 */
export type ThemeItem = {
  id: string;                  // 'itm_' + 일련번호(페이지 안에서 유일)
  title: string;               // 테마 타이틀, 200바이트, 게시 필수. 빈 값은 ''
  contentsId: string | null;   // 연결 콘텐츠 ID, 게시 필수(있는 콘텐츠). 사진·이름은 볼 때 콘텐츠에서 읽는다
  startDate: YMD | null;       // 노출 시작일(선택, 종료일과 함께)
  endDate: YMD | null;
  linkTarget: LinkTarget;
  hidden: boolean;
};

export type BannerSlideSection = SectionBase & { type: 'bannerSlide'; maxCount: number | null; autoplay: boolean; intervalSec: number; langItems: LangItems<BannerItem> };
export type PartnerListSection = SectionBase & { type: 'partnerList'; title: L10n; categories: string[]; sort: 'popular' | 'latest'; showSortTabs: boolean; count: number; more: MoreLink };
export type EventListSection   = SectionBase & { type: 'eventList'; title: L10n; count: number; autoplay: boolean; more: MoreLink };
export type ThemeListSection   = SectionBase & { type: 'themeList'; title: L10n; count: number; more: MoreLink; langItems: LangItems<ThemeItem> };

export type PageSection =
  | IntroSection | ImageTextSection | LevelCardsSection | StepCardsSection | IconGridSection
  | NoticeSection | ButtonSection | QuickLinksSection | TableSection | CardGroupSection
  | BannerSlideSection | PartnerListSection | EventListSection | ThemeListSection;

export function emptyL10n(): L10n {
  return { kr: null, en: null, jp: null, cn: null, zh: null };
}

export function emptyLangItems<T>(): LangItems<T> {
  return { kr: [], en: [], jp: [], cn: [], zh: [] };
}

/** langItems가 없거나 일부 언어 키가 빠진 옛 섹션을 다섯 언어 배열로 안전하게 정규화 */
export function normalizeLangItems<T>(
  langItems: Partial<Record<LangCd, readonly T[]>> | null | undefined
): LangItems<T> {
  return {
    kr: Array.isArray(langItems?.kr) ? [...langItems.kr] : [],
    en: Array.isArray(langItems?.en) ? [...langItems.en] : [],
    jp: Array.isArray(langItems?.jp) ? [...langItems.jp] : [],
    cn: Array.isArray(langItems?.cn) ? [...langItems.cn] : [],
    zh: Array.isArray(langItems?.zh) ? [...langItems.zh] : [],
  };
}
