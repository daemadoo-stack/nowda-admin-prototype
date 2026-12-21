import dayjs from 'dayjs';
import { byteLength, bytesHint } from '../../../components/ByteLimitInput';
import {
  isYmdRangeReversed,
  YMD_ORDER_ERROR_MSG,
} from '../../../components/YmdRangeInput';
import {
  BLOCK_TYPES,
  emptyL10n,
  emptyLangItems,
  normalizeLangItems,
  type BannerItem,
  type BannerSlideSection,
  type BlockType,
  type ButtonSection,
  type CardGroupSection,
  type EventListSection,
  type GroupCard,
  type IconGridSection,
  type IconItem,
  type ImageTextSection,
  type IntroSection,
  type L10n,
  type LevelCard,
  type LevelCardsSection,
  type NoticeSection,
  type PageSection,
  type PartnerListSection,
  type QuickLink,
  type QuickLinksSection,
  type StepCard,
  type StepCardsSection,
  type TableRow,
  type TableSection,
  type ThemeItem,
  type ThemeListSection,
} from '../../../data/pageSchema';
import type { LangCd, YMD } from '../../../data/types';
import { LANGS } from '../../../lib/langs';
import { formatMsg } from '../../../lib/messages';
import { mockTranslate } from '../../../lib/translateMock';

export const PAGE_LINK_FORMAT_MSG = '링크는 http://, https:// 또는 /로 시작해야 합니다.';
export const YMD_PAIR_ERROR_MSG = '시작일과 종료일을 함께 입력하세요.';
export const PAGE_IMAGE_FORMATS = ['jpg', 'png', 'webp', 'svg'] as const;

export type BlockGroup = 'general' | 'data';

export type DataSourceInfo = {
  menuId: 'partner' | 'event';
  menuLabel: string;
};

export type ItemRangeInfo = {
  unit: '카드' | '항목' | '행';
  min: number;
  max: number;
};

export type BlockDef = {
  type: BlockType;
  group: BlockGroup;
  name: string;
  /** PGE-02-P01 카드 내용 한 줄 (기획서 6.19 표 '내용' 열 / pge.html) */
  summary: string;
  /** PGE-02 섹션 편집 머리 설명 한 줄 */
  description: string;
  hasBackground: boolean;
  dataSource?: DataSourceInfo;
  itemRange?: ItemRangeInfo;
};

export const BLOCK_DEFS: Record<BlockType, BlockDef> = {
  intro: {
    type: 'intro',
    group: 'general',
    name: '소개 문단',
    summary: '작은 제목·제목·본문',
    description: '페이지나 주제를 소개하는 제목과 본문을 보여 줍니다.',
    hasBackground: true,
  },
  imageText: {
    type: 'imageText',
    group: 'general',
    name: '이미지+문단',
    summary: '제목·본문·이미지 1장',
    description: '이미지와 문단을 나란히 배치해 내용을 설명합니다.',
    hasBackground: true,
  },
  levelCards: {
    type: 'levelCards',
    group: 'general',
    name: '혜택 레벨 카드',
    summary: '레벨 카드 1~6개',
    description: '레벨별 조건과 혜택을 카드로 보여 줍니다.',
    hasBackground: true,
    itemRange: { unit: '카드', min: 1, max: 6 },
  },
  stepCards: {
    type: 'stepCards',
    group: 'general',
    name: '단계 카드',
    summary: '단계 카드 1~6개',
    description: '순서가 있는 이용 방법을 카드로 보여 줍니다.',
    hasBackground: true,
    itemRange: { unit: '카드', min: 1, max: 6 },
  },
  iconGrid: {
    type: 'iconGrid',
    group: 'general',
    name: '아이콘 항목 그리드',
    summary: '아이콘 항목 1~24개',
    description: '아이콘과 짧은 설명을 격자로 나열합니다.',
    hasBackground: true,
    itemRange: { unit: '항목', min: 1, max: 24 },
  },
  notice: {
    type: 'notice',
    group: 'general',
    name: '안내 박스',
    summary: '제목·본문, 안내·주의',
    description: '안내나 주의 사항을 강조 상자로 보여 줍니다.',
    hasBackground: true,
  },
  button: {
    type: 'button',
    group: 'general',
    name: '버튼',
    summary: '버튼 글자·링크',
    description: '다른 페이지나 외부 링크로 이동하는 버튼을 넣습니다.',
    hasBackground: true,
  },
  quickLinks: {
    type: 'quickLinks',
    group: 'general',
    name: '바로가기 메뉴',
    summary: '링크 항목 2~6개',
    description: '주요 페이지로 바로 이동하는 가로 메뉴를 만듭니다.',
    hasBackground: true,
    itemRange: { unit: '항목', min: 2, max: 6 },
  },
  table: {
    type: 'table',
    group: 'general',
    name: '표',
    summary: '제목·열 머리·행(2~4열, 1~20행)·주석',
    description: '열 머리와 행으로 이루어진 표입니다. 모바일에서는 표를 옆으로 밀어 봅니다.',
    hasBackground: true,
    itemRange: { unit: '행', min: 1, max: 20 },
  },
  cardGroup: {
    type: 'cardGroup',
    group: 'general',
    name: '카드 묶음',
    summary: '카드 1~6개(이미지·제목·설명·버튼)',
    description:
      '제목·설명·버튼이 있는 카드를 2~3열로 늘어놓습니다. 모바일에서는 세로로 쌓입니다.',
    hasBackground: true,
    itemRange: { unit: '카드', min: 1, max: 6 },
  },
  bannerSlide: {
    type: 'bannerSlide',
    group: 'general',
    name: '배너 슬라이드',
    summary: '언어별 배너(이미지·문구·노출 기간)',
    description:
      '메인 상단 배너를 슬라이드로 보여 줍니다. 언어마다 배너 목록을 따로 둡니다.',
    hasBackground: false,
  },
  partnerList: {
    type: 'partnerList',
    group: 'data',
    name: '혜택 제휴처 목록',
    summary: '제휴처 데이터, 분류·정렬·개수',
    description: '제휴처 정보/혜택 관리의 제휴처를 카드로 보여 줍니다.',
    hasBackground: true,
    dataSource: { menuId: 'partner', menuLabel: '제휴처 정보/혜택 관리' },
  },
  eventList: {
    type: 'eventList',
    group: 'data',
    name: '이벤트 목록',
    summary: '진행 중 이벤트 자동',
    description: '나우다 이벤트 관리의 진행 중 이벤트를 슬라이드로 보여 줍니다.',
    hasBackground: true,
    dataSource: { menuId: 'event', menuLabel: '나우다 이벤트 관리' },
  },
  themeList: {
    type: 'themeList',
    group: 'general',
    name: '테마여행 목록',
    summary: '언어별 테마여행 카드(비짓제주 콘텐츠 연결)',
    description:
      '비짓제주 콘텐츠를 테마여행 카드로 보여 줍니다. 언어마다 목록을 따로 둡니다.',
    hasBackground: true,
  },
};

export const GENERAL_BLOCK_DEFS: BlockDef[] = BLOCK_TYPES.filter(
  (t) => BLOCK_DEFS[t].group === 'general'
).map((t) => BLOCK_DEFS[t]);

export const DATA_BLOCK_DEFS: BlockDef[] = BLOCK_TYPES.filter(
  (t) => BLOCK_DEFS[t].group === 'data'
).map((t) => BLOCK_DEFS[t]);

export function isDataBlock(type: BlockType): boolean {
  return BLOCK_DEFS[type].group === 'data';
}

/** 페이지 데이터 및 게시 이력(reservedIds) 안의 sec_번호 최대값 + 1 생성 */
export function nextSectionId(
  sections: readonly PageSection[],
  reservedIds?: Iterable<string>
): string {
  let max = 0;
  const check = (id: string) => {
    const m = /^sec_(\d+)$/.exec(id);
    if (m) {
      const n = Number(m[1]);
      if (n > max) max = n;
    }
  };
  for (const sec of sections) {
    check(sec.id);
  }
  if (reservedIds) {
    for (const id of reservedIds) {
      check(id);
    }
  }
  return `sec_${max + 1}`;
}

/** 페이지 데이터 전체(모든 섹션의 cards·items)에서 itm_번호 최대값 추출 */
export function maxItemNumber(
  sections: readonly PageSection[],
  extraIds: readonly string[] = []
): number {
  let max = 0;
  const check = (id: string) => {
    const m = /^itm_(\d+)$/.exec(id);
    if (m) {
      const n = Number(m[1]);
      if (n > max) max = n;
    }
  };
  for (const sec of sections) {
    if (
      sec.type === 'levelCards' ||
      sec.type === 'stepCards' ||
      sec.type === 'cardGroup'
    ) {
      for (const card of sec.cards) check(card.id);
    } else if (sec.type === 'iconGrid' || sec.type === 'quickLinks') {
      for (const item of sec.items) check(item.id);
    } else if (sec.type === 'table') {
      for (const row of sec.rows) check(row.id);
    } else if (sec.type === 'bannerSlide' || sec.type === 'themeList') {
      const li = normalizeLangItems<{ id: string }>(sec.langItems);
      for (const langInfo of LANGS) {
        for (const item of li[langInfo.code]) {
          check(item.id);
        }
      }
    }
  }
  for (const id of extraIds) check(id);
  return max;
}

/** 페이지 데이터 전체에서 유일한 새 카드·항목 ID('itm_' + n) 생성 */
export function nextItemId(
  sections: readonly PageSection[],
  extraIds: readonly string[] = []
): string {
  return `itm_${maxItemNumber(sections, extraIds) + 1}`;
}

export function createLevelCard(id: string, orderNum: number): LevelCard {
  return {
    id,
    level: { ...emptyL10n(), kr: `Level ${orderNum}` },
    name: emptyL10n(),
    condition: emptyL10n(),
    benefits: emptyL10n(),
    image: null,
  };
}

export function createStepCard(id: string, orderNum: number): StepCard {
  return {
    id,
    stepLabel: { ...emptyL10n(), kr: `Step ${orderNum}` },
    title: emptyL10n(),
    body: emptyL10n(),
    note: emptyL10n(),
    image: null,
  };
}

export function createIconItem(id: string): IconItem {
  return {
    id,
    icon: null,
    label: emptyL10n(),
    text: emptyL10n(),
  };
}

export function createQuickLink(id: string): QuickLink {
  return {
    id,
    label: emptyL10n(),
    url: '',
    target: 'current',
  };
}

export function createGroupCard(id: string): GroupCard {
  return {
    id,
    image: null,
    imageAlt: emptyL10n(),
    title: emptyL10n(),
    body: emptyL10n(),
    buttonLabel: emptyL10n(),
    buttonUrl: null,
    buttonTarget: 'current',
  };
}

export const TABLE_COLUMN_RANGE = { min: 2, max: 4 } as const;

/** [D-45] 언어별 항목 목록 한도 (배너 20, 테마여행 30) */
export const BANNER_ITEM_MAX = 20;
export const THEME_ITEM_MAX = 30;

export function createTableRow(id: string, columnCount: number): TableRow {
  return {
    id,
    cells: Array.from({ length: columnCount }, () => emptyL10n()),
  };
}

/** [D-45] 배너 항목 새 기본값 (R-06: 현재 탭, 숨김 아님) */
export function createBannerItem(id: string): BannerItem {
  return {
    id,
    name: '',
    subtitle: null,
    image: null,
    startDate: null,
    endDate: null,
    linkUrl: null,
    linkTarget: 'current',
    hidden: false,
  };
}

/** [D-45] 테마여행 항목 새 기본값 (R-06: 현재 탭, 숨김 아님, 기간 상시) */
export function createThemeItem(
  id: string,
  contentsId: string | null = null
): ThemeItem {
  return {
    id,
    title: '',
    contentsId,
    startDate: null,
    endDate: null,
    linkTarget: 'current',
    hidden: false,
  };
}

// ───────── [D-45] 언어별 항목(배너·테마 공통) 상태 계산 · 기간 표시 ─────────

export type LangItemBase = {
  id: string;
  startDate: YMD | null;
  endDate: YMD | null;
  hidden: boolean;
};

export type LangItemStatus =
  | 'hidden'
  | 'noPeriod'
  | 'scheduled'
  | 'ended'
  | 'active'
  | 'always';

export const LANG_ITEM_STATUS_META: Record<
  LangItemStatus,
  { label: string; color: 'default' | 'red' | 'blue' | 'green' }
> = {
  hidden: { label: '숨김', color: 'default' },
  noPeriod: { label: '기간 없음', color: 'red' },
  scheduled: { label: '예정', color: 'blue' },
  ended: { label: '종료', color: 'default' },
  active: { label: '노출 중', color: 'green' },
  always: { label: '상시', color: 'green' },
};

export type LangItemSummaryCounts = {
  total: number;
  active: number;
  scheduled: number;
  ended: number;
  hidden: number;
  noPeriod: number;
};

/** 8자리 YYYYMMDD 유효 날짜 문자열 여부 검사 */
export function isValidYmdString(val: string | null | undefined): boolean {
  if (typeof val !== 'string' || !/^\d{8}$/.test(val)) return false;
  const d = dayjs(val);
  return d.isValid() && d.format('YYYYMMDD') === val;
}

/**
 * [D-45] 언어별 항목 상태 계산 (배너·테마 공용, 기획서 6.19 ③-1):
 * 오늘 = 브라우저 날짜 YYYYMMDD, 우선순위:
 * 숨김(회색) → 기간 없음(빨강, 배너만) → 예정(파랑) → 종료(회색) → 노출 중(초록) / 상시(초록, 테마만)
 */
export function getLangItemStatus(
  item: Pick<LangItemBase, 'hidden' | 'startDate' | 'endDate'>,
  options: { requirePeriod: boolean; today?: YMD }
): LangItemStatus {
  if (item.hidden) return 'hidden';
  const today = options.today ?? dayjs().format('YYYYMMDD');

  if (options.requirePeriod) {
    if (!item.startDate || !item.endDate) return 'noPeriod';
    if (today < item.startDate) return 'scheduled';
    if (today > item.endDate) return 'ended';
    return 'active';
  }

  if (!item.startDate && !item.endDate) return 'always';
  if (item.startDate && today < item.startDate) return 'scheduled';
  if (item.endDate && today > item.endDate) return 'ended';
  return 'active';
}

/** 언어별 항목 목록 상태 요약 건수 계산 (상시는 노출 중에 포함) */
export function summarizeLangItems(
  items: readonly Pick<LangItemBase, 'hidden' | 'startDate' | 'endDate'>[],
  options: { requirePeriod: boolean; today?: YMD }
): LangItemSummaryCounts {
  const today = options.today ?? dayjs().format('YYYYMMDD');
  const counts: LangItemSummaryCounts = {
    total: items.length,
    active: 0,
    scheduled: 0,
    ended: 0,
    hidden: 0,
    noPeriod: 0,
  };
  for (const item of items) {
    const st = getLangItemStatus(item, {
      requirePeriod: options.requirePeriod,
      today,
    });
    if (st === 'hidden') counts.hidden += 1;
    else if (st === 'noPeriod') counts.noPeriod += 1;
    else if (st === 'scheduled') counts.scheduled += 1;
    else if (st === 'ended') counts.ended += 1;
    else counts.active += 1; // 'active' | 'always'
  }
  return counts;
}

function formatYmdDots(ymd: YMD | null | undefined): string | null {
  if (!ymd) return null;
  const cleaned = ymd.replace(/\D/g, '');
  if (cleaned.length !== 8) return null;
  return `${cleaned.slice(0, 4)}.${cleaned.slice(4, 6)}.${cleaned.slice(6, 8)}`;
}

/** 항목 상자 머리 노출 기간 문자열 ('YYYY.MM.DD ~ YYYY.MM.DD', 비면 emptyLabel) */
export function formatLangItemPeriod(
  startDate: YMD | null | undefined,
  endDate: YMD | null | undefined,
  emptyLabel: string
): string {
  const s = formatYmdDots(startDate);
  const e = formatYmdDots(endDate);
  if (s && e) return `${s} ~ ${e}`;
  if (!s && !e) return emptyLabel;
  if (s) return `${s} ~`;
  return `~ ${e}`;
}

/**
 * 저장 전 정리:
 * - table: 각 행의 칸 수를 열 머리 수에 맞춘다(모자라면 빈 칸 추가, 남으면 자름)
 * - bannerSlide·themeList: langItems 5개 언어 키를 보장(잃지 않음)
 */
export function normalizeSectionForSave(section: PageSection): PageSection {
  if (section.type === 'table') {
    const n = section.headers.length;
    return {
      ...section,
      rows: section.rows.map((row) => {
        if (row.cells.length === n) return row;
        const cells = row.cells.slice(0, n);
        while (cells.length < n) cells.push(emptyL10n());
        return { ...row, cells };
      }),
    };
  }
  if (section.type === 'bannerSlide') {
    return {
      ...section,
      langItems: normalizeLangItems(section.langItems),
    };
  }
  if (section.type === 'themeList') {
    return {
      ...section,
      langItems: normalizeLangItems(section.langItems),
    };
  }
  return section;
}

/** 기획서 7.8절 '새 섹션 기본값'대로 새 섹션 객체 생성 */
export function createDefaultSection(
  type: BlockType,
  existingSections: readonly PageSection[],
  reservedIds?: Iterable<string>
): PageSection {
  const id = nextSectionId(existingSections, reservedIds);
  let itemSeq = maxItemNumber(existingSections);
  const allocItem = () => {
    itemSeq += 1;
    return `itm_${itemSeq}`;
  };

  switch (type) {
    case 'intro': {
      const sec: IntroSection = {
        id,
        type: 'intro',
        hidden: false,
        background: 'white',
        eyebrow: emptyL10n(),
        title: emptyL10n(),
        body: emptyL10n(),
        align: 'center',
        backgroundImage: null,
        backgroundTextTone: 'light',
      };
      return sec;
    }
    case 'imageText': {
      const sec: ImageTextSection = {
        id,
        type: 'imageText',
        hidden: false,
        background: 'white',
        title: emptyL10n(),
        body: emptyL10n(),
        image: null,
        imageAlt: emptyL10n(),
        imagePosition: 'right',
      };
      return sec;
    }
    case 'levelCards': {
      const sec: LevelCardsSection = {
        id,
        type: 'levelCards',
        hidden: false,
        background: 'white',
        title: emptyL10n(),
        description: emptyL10n(),
        cards: [
          createLevelCard(allocItem(), 1),
          createLevelCard(allocItem(), 2),
          createLevelCard(allocItem(), 3),
        ],
      };
      return sec;
    }
    case 'stepCards': {
      const sec: StepCardsSection = {
        id,
        type: 'stepCards',
        hidden: false,
        background: 'white',
        title: emptyL10n(),
        description: emptyL10n(),
        cards: [
          createStepCard(allocItem(), 1),
          createStepCard(allocItem(), 2),
          createStepCard(allocItem(), 3),
        ],
      };
      return sec;
    }
    case 'iconGrid': {
      const sec: IconGridSection = {
        id,
        type: 'iconGrid',
        hidden: false,
        background: 'white',
        title: emptyL10n(),
        description: emptyL10n(),
        columns: 4,
        items: [
          createIconItem(allocItem()),
          createIconItem(allocItem()),
          createIconItem(allocItem()),
          createIconItem(allocItem()),
        ],
      };
      return sec;
    }
    case 'notice': {
      const sec: NoticeSection = {
        id,
        type: 'notice',
        hidden: false,
        background: 'white',
        title: emptyL10n(),
        body: emptyL10n(),
        tone: 'info',
      };
      return sec;
    }
    case 'button': {
      const sec: ButtonSection = {
        id,
        type: 'button',
        hidden: false,
        background: 'white',
        label: emptyL10n(),
        url: '',
        target: 'current',
        variant: 'primary',
        align: 'center',
      };
      return sec;
    }
    case 'quickLinks': {
      const sec: QuickLinksSection = {
        id,
        type: 'quickLinks',
        hidden: false,
        background: 'white',
        items: [
          createQuickLink(allocItem()),
          createQuickLink(allocItem()),
          createQuickLink(allocItem()),
        ],
      };
      return sec;
    }
    case 'table': {
      const sec: TableSection = {
        id,
        type: 'table',
        hidden: false,
        background: 'white',
        title: emptyL10n(),
        description: emptyL10n(),
        headers: [
          { ...emptyL10n(), kr: '항목' },
          { ...emptyL10n(), kr: '내용' },
        ],
        rows: [
          createTableRow(allocItem(), 2),
          createTableRow(allocItem(), 2),
          createTableRow(allocItem(), 2),
        ],
        note: emptyL10n(),
      };
      return sec;
    }
    case 'cardGroup': {
      const sec: CardGroupSection = {
        id,
        type: 'cardGroup',
        hidden: false,
        background: 'white',
        title: emptyL10n(),
        description: emptyL10n(),
        columns: 3,
        cards: [
          createGroupCard(allocItem()),
          createGroupCard(allocItem()),
          createGroupCard(allocItem()),
        ],
      };
      return sec;
    }
    case 'bannerSlide': {
      const sec: BannerSlideSection = {
        id,
        type: 'bannerSlide',
        hidden: false,
        background: 'white',
        maxCount: null,
        autoplay: true,
        intervalSec: 5,
        langItems: emptyLangItems(),
      };
      return sec;
    }
    case 'partnerList': {
      const sec: PartnerListSection = {
        id,
        type: 'partnerList',
        hidden: false,
        background: 'white',
        title: emptyL10n(),
        categories: [],
        sort: 'popular',
        showSortTabs: true,
        count: 10,
        more: { show: false, url: null },
      };
      return sec;
    }
    case 'eventList': {
      const sec: EventListSection = {
        id,
        type: 'eventList',
        hidden: false,
        background: 'white',
        title: emptyL10n(),
        count: 5,
        autoplay: true,
        more: { show: false, url: null },
      };
      return sec;
    }
    case 'themeList': {
      const sec: ThemeListSection = {
        id,
        type: 'themeList',
        hidden: false,
        background: 'white',
        title: emptyL10n(),
        count: 8,
        more: { show: false, url: null },
        langItems: emptyLangItems(),
      };
      return sec;
    }
  }
}

/**
 * 섹션 목록에 표시할 섹션 제목 추출 (기획서 6.19절, T18 · D-45):
 * - 국문 title, 없으면 '(제목 없음)'
 * - button: 버튼 글자(label.kr)
 * - quickLinks: 첫 항목 글자 + ' 외 n' (항목 2개 이상)
 * - bannerSlide: '배너 {n}건' (국문 목록 건수, 숨김 포함)
 */
export function getSectionDisplayTitle(section: PageSection): string {
  switch (section.type) {
    case 'bannerSlide':
      return `배너 ${normalizeLangItems(section.langItems).kr.length}건`;
    case 'button':
      return section.label.kr?.trim() || '(제목 없음)';
    case 'quickLinks': {
      const first = section.items[0]?.label.kr?.trim();
      if (!first) return '(제목 없음)';
      const rest = section.items.length - 1;
      return rest > 0 ? `${first} 외 ${rest}` : first;
    }
    default:
      return section.title.kr?.trim() || '(제목 없음)';
  }
}

/** 값이 비어 있거나 http://, https:// 또는 /로 시작하는지 검사 */
export function isValidPageLink(url: string | null | undefined): boolean {
  if (!url || !url.trim()) return true;
  return /^(https?:\/\/|\/)/i.test(url.trim());
}

// ───────── 섹션 저장 검증 (바이트 초과 · 링크 형식 · 숫자 범위) ─────────

export type SectionFieldError = {
  sectionId: string;
  fieldKey: string;
  lang: LangCd | null;
  itemId?: string;
  message: string;
};

export function makeErrorDomKey(
  sectionId: string,
  fieldKey: string,
  lang: LangCd | null
): string {
  return `${sectionId}:${fieldKey}:${lang ?? 'common'}`;
}

function byteLimitErrorMsg(maxBytes: number): string {
  return `최대 ${maxBytes} byte(${bytesHint(maxBytes)})까지 입력할 수 있습니다.`;
}

function checkL10nBytes(
  errors: SectionFieldError[],
  sectionId: string,
  fieldKey: string,
  l10n: L10n,
  maxBytes: number,
  itemId?: string
): void {
  for (const langInfo of LANGS) {
    const val = l10n[langInfo.code];
    if (val && byteLength(val) > maxBytes) {
      errors.push({
        sectionId,
        fieldKey,
        lang: langInfo.code,
        itemId,
        message: byteLimitErrorMsg(maxBytes),
      });
    }
  }
}

function checkLinkField(
  errors: SectionFieldError[],
  sectionId: string,
  fieldKey: string,
  url: string | null | undefined,
  itemId?: string
): void {
  if (!url) return;
  if (byteLength(url) > 500) {
    errors.push({
      sectionId,
      fieldKey,
      lang: null,
      itemId,
      message: byteLimitErrorMsg(500),
    });
    return;
  }
  if (!isValidPageLink(url)) {
    errors.push({
      sectionId,
      fieldKey,
      lang: null,
      itemId,
      message: PAGE_LINK_FORMAT_MSG,
    });
  }
}

function checkIntRange(
  errors: SectionFieldError[],
  sectionId: string,
  fieldKey: string,
  label: string,
  value: number | null | undefined,
  min: number,
  max: number,
  allowNull: boolean
): void {
  if (value === null || value === undefined) {
    if (!allowNull) {
      errors.push({
        sectionId,
        fieldKey,
        lang: null,
        message: formatMsg(label, `${min}~${max} 정수`),
      });
    }
    return;
  }
  if (!Number.isInteger(value) || value < min || value > max) {
    errors.push({
      sectionId,
      fieldKey,
      lang: null,
      message: formatMsg(label, `${min}~${max} 정수`),
    });
  }
}

/** 단일 섹션의 저장 시 검증(문구 바이트 초과·링크 형식·숫자 범위). 빈 문구는 허용. */
export function validateSectionForSave(section: PageSection): SectionFieldError[] {
  const errors: SectionFieldError[] = [];
  const sid = section.id;

  switch (section.type) {
    case 'intro':
      checkL10nBytes(errors, sid, 'eyebrow', section.eyebrow, 100);
      checkL10nBytes(errors, sid, 'title', section.title, 200);
      checkL10nBytes(errors, sid, 'body', section.body, 2000);
      break;
    case 'imageText':
      checkL10nBytes(errors, sid, 'title', section.title, 200);
      checkL10nBytes(errors, sid, 'body', section.body, 2000);
      checkL10nBytes(errors, sid, 'imageAlt', section.imageAlt, 200);
      break;
    case 'levelCards':
      checkL10nBytes(errors, sid, 'title', section.title, 200);
      checkL10nBytes(errors, sid, 'description', section.description, 500);
      for (const card of section.cards) {
        checkL10nBytes(errors, sid, `cards.${card.id}.level`, card.level, 50, card.id);
        checkL10nBytes(errors, sid, `cards.${card.id}.name`, card.name, 100, card.id);
        checkL10nBytes(errors, sid, `cards.${card.id}.condition`, card.condition, 300, card.id);
        checkL10nBytes(errors, sid, `cards.${card.id}.benefits`, card.benefits, 1000, card.id);
      }
      break;
    case 'stepCards':
      checkL10nBytes(errors, sid, 'title', section.title, 200);
      checkL10nBytes(errors, sid, 'description', section.description, 500);
      for (const card of section.cards) {
        checkL10nBytes(errors, sid, `cards.${card.id}.stepLabel`, card.stepLabel, 50, card.id);
        checkL10nBytes(errors, sid, `cards.${card.id}.title`, card.title, 200, card.id);
        checkL10nBytes(errors, sid, `cards.${card.id}.body`, card.body, 1000, card.id);
        checkL10nBytes(errors, sid, `cards.${card.id}.note`, card.note, 300, card.id);
      }
      break;
    case 'iconGrid':
      checkL10nBytes(errors, sid, 'title', section.title, 200);
      checkL10nBytes(errors, sid, 'description', section.description, 500);
      for (const item of section.items) {
        checkL10nBytes(errors, sid, `items.${item.id}.label`, item.label, 100, item.id);
        checkL10nBytes(errors, sid, `items.${item.id}.text`, item.text, 300, item.id);
      }
      break;
    case 'notice':
      checkL10nBytes(errors, sid, 'title', section.title, 200);
      checkL10nBytes(errors, sid, 'body', section.body, 2000);
      break;
    case 'button':
      checkL10nBytes(errors, sid, 'label', section.label, 100);
      checkLinkField(errors, sid, 'url', section.url);
      break;
    case 'quickLinks':
      for (const item of section.items) {
        checkL10nBytes(errors, sid, `items.${item.id}.label`, item.label, 50, item.id);
        checkLinkField(errors, sid, `items.${item.id}.url`, item.url, item.id);
      }
      break;
    case 'table':
      checkL10nBytes(errors, sid, 'title', section.title, 200);
      checkL10nBytes(errors, sid, 'description', section.description, 500);
      checkL10nBytes(errors, sid, 'note', section.note, 300);
      section.headers.forEach((h, idx) => {
        checkL10nBytes(errors, sid, `headers.${idx}`, h, 50);
      });
      for (const row of section.rows) {
        section.headers.forEach((_, idx) => {
          const cell = row.cells[idx];
          if (cell) {
            checkL10nBytes(errors, sid, `rows.${row.id}.cells.${idx}`, cell, 200, row.id);
          }
        });
      }
      break;
    case 'cardGroup':
      checkL10nBytes(errors, sid, 'title', section.title, 200);
      checkL10nBytes(errors, sid, 'description', section.description, 500);
      for (const card of section.cards) {
        checkL10nBytes(errors, sid, `cards.${card.id}.imageAlt`, card.imageAlt, 200, card.id);
        checkL10nBytes(errors, sid, `cards.${card.id}.title`, card.title, 100, card.id);
        checkL10nBytes(errors, sid, `cards.${card.id}.body`, card.body, 1000, card.id);
        checkL10nBytes(errors, sid, `cards.${card.id}.buttonLabel`, card.buttonLabel, 50, card.id);
        checkLinkField(errors, sid, `cards.${card.id}.buttonUrl`, card.buttonUrl, card.id);
      }
      break;
    case 'bannerSlide': {
      checkIntRange(errors, sid, 'maxCount', '최대 개수', section.maxCount, 1, 10, true);
      checkIntRange(errors, sid, 'intervalSec', '넘김 간격', section.intervalSec, 3, 10, false);
      const li = normalizeLangItems(section.langItems);
      for (const langInfo of LANGS) {
        const lang = langInfo.code;
        for (const item of li[lang]) {
          if (item.name && byteLength(item.name) > 200) {
            errors.push({
              sectionId: sid,
              fieldKey: `langItems.${item.id}.name`,
              lang,
              itemId: item.id,
              message: byteLimitErrorMsg(200),
            });
          }
          if (item.subtitle && byteLength(item.subtitle) > 200) {
            errors.push({
              sectionId: sid,
              fieldKey: `langItems.${item.id}.subtitle`,
              lang,
              itemId: item.id,
              message: byteLimitErrorMsg(200),
            });
          }
          const startValid = !item.startDate || isValidYmdString(item.startDate);
          const endValid = !item.endDate || isValidYmdString(item.endDate);
          if (!startValid) {
            errors.push({
              sectionId: sid,
              fieldKey: `langItems.${item.id}.startDate`,
              lang,
              itemId: item.id,
              message: formatMsg('노출 시작일', '올바른 날짜 형식'),
            });
          }
          if (!endValid) {
            errors.push({
              sectionId: sid,
              fieldKey: `langItems.${item.id}.endDate`,
              lang,
              itemId: item.id,
              message: formatMsg('노출 종료일', '올바른 날짜 형식'),
            });
          }
          if (
            item.startDate &&
            item.endDate &&
            startValid &&
            endValid &&
            isYmdRangeReversed(item.startDate, item.endDate)
          ) {
            errors.push({
              sectionId: sid,
              fieldKey: `langItems.${item.id}.period`,
              lang,
              itemId: item.id,
              message: YMD_ORDER_ERROR_MSG,
            });
          }
          if (item.linkUrl) {
            if (byteLength(item.linkUrl) > 500) {
              errors.push({
                sectionId: sid,
                fieldKey: `langItems.${item.id}.linkUrl`,
                lang,
                itemId: item.id,
                message: byteLimitErrorMsg(500),
              });
            } else if (!isValidPageLink(item.linkUrl)) {
              errors.push({
                sectionId: sid,
                fieldKey: `langItems.${item.id}.linkUrl`,
                lang,
                itemId: item.id,
                message: PAGE_LINK_FORMAT_MSG,
              });
            }
          }
        }
      }
      break;
    }
    case 'partnerList':
      checkL10nBytes(errors, sid, 'title', section.title, 200);
      checkIntRange(errors, sid, 'count', '표시 개수', section.count, 4, 20, false);
      if (section.more.show) {
        checkLinkField(errors, sid, 'more.url', section.more.url);
      }
      break;
    case 'eventList':
      checkL10nBytes(errors, sid, 'title', section.title, 200);
      checkIntRange(errors, sid, 'count', '표시 개수', section.count, 1, 10, false);
      if (section.more.show) {
        checkLinkField(errors, sid, 'more.url', section.more.url);
      }
      break;
    case 'themeList': {
      checkL10nBytes(errors, sid, 'title', section.title, 200);
      checkIntRange(errors, sid, 'count', '표시 개수', section.count, 4, 20, false);
      if (section.more.show) {
        checkLinkField(errors, sid, 'more.url', section.more.url);
      }
      const li = normalizeLangItems(section.langItems);
      for (const langInfo of LANGS) {
        const lang = langInfo.code;
        for (const item of li[lang]) {
          if (item.title && byteLength(item.title) > 200) {
            errors.push({
              sectionId: sid,
              fieldKey: `langItems.${item.id}.title`,
              lang,
              itemId: item.id,
              message: byteLimitErrorMsg(200),
            });
          }
          const startValid = !item.startDate || isValidYmdString(item.startDate);
          const endValid = !item.endDate || isValidYmdString(item.endDate);
          if (!startValid) {
            errors.push({
              sectionId: sid,
              fieldKey: `langItems.${item.id}.startDate`,
              lang,
              itemId: item.id,
              message: formatMsg('노출 시작일', '올바른 날짜 형식'),
            });
          }
          if (!endValid) {
            errors.push({
              sectionId: sid,
              fieldKey: `langItems.${item.id}.endDate`,
              lang,
              itemId: item.id,
              message: formatMsg('노출 종료일', '올바른 날짜 형식'),
            });
          }
          const hasStart = Boolean(item.startDate);
          const hasEnd = Boolean(item.endDate);
          if (hasStart !== hasEnd) {
            errors.push({
              sectionId: sid,
              fieldKey: `langItems.${item.id}.period`,
              lang,
              itemId: item.id,
              message: YMD_PAIR_ERROR_MSG,
            });
          } else if (
            item.startDate &&
            item.endDate &&
            startValid &&
            endValid &&
            isYmdRangeReversed(item.startDate, item.endDate)
          ) {
            errors.push({
              sectionId: sid,
              fieldKey: `langItems.${item.id}.period`,
              lang,
              itemId: item.id,
              message: YMD_ORDER_ERROR_MSG,
            });
          }
        }
      }
      break;
    }
  }

  return errors;
}

/** 모든 섹션의 저장 검증 */
export function validateSectionsForSave(sections: readonly PageSection[]): SectionFieldError[] {
  const all: SectionFieldError[] = [];
  for (const sec of sections) {
    all.push(...validateSectionForSave(sec));
  }
  return all;
}

// ───────── 섹션 모의 자동 번역 도우미 (4.7절 · T18) ─────────

function collectSectionL10ns(section: PageSection): L10n[] {
  switch (section.type) {
    case 'intro':
      return [section.eyebrow, section.title, section.body];
    case 'imageText':
      return [section.title, section.body, section.imageAlt];
    case 'levelCards':
      return [
        section.title,
        section.description,
        ...section.cards.flatMap((c) => [c.level, c.name, c.condition, c.benefits]),
      ];
    case 'stepCards':
      return [
        section.title,
        section.description,
        ...section.cards.flatMap((c) => [c.stepLabel, c.title, c.body, c.note]),
      ];
    case 'iconGrid':
      return [
        section.title,
        section.description,
        ...section.items.flatMap((it) => [it.label, it.text]),
      ];
    case 'notice':
      return [section.title, section.body];
    case 'button':
      return [section.label];
    case 'quickLinks':
      return section.items.map((it) => it.label);
    case 'table':
      return [
        section.title,
        section.description,
        ...section.headers,
        ...section.rows.flatMap((r) => r.cells),
        section.note,
      ];
    case 'cardGroup':
      return [
        section.title,
        section.description,
        ...section.cards.flatMap((c) => [c.imageAlt, c.title, c.body, c.buttonLabel]),
      ];
    case 'bannerSlide':
      return [];
    case 'partnerList':
    case 'eventList':
    case 'themeList':
      return [section.title];
  }
}

export function sectionHasKrText(section: PageSection): boolean {
  return collectSectionL10ns(section).some((l) => Boolean(l.kr?.trim()));
}

export function sectionHasLangText(section: PageSection, lang: LangCd): boolean {
  return collectSectionL10ns(section).some((l) => Boolean(l[lang]?.trim()));
}

async function translateL10n(l10n: L10n, targetLang: LangCd): Promise<L10n> {
  if (!l10n.kr || !l10n.kr.trim()) {
    return l10n;
  }
  const translated = await mockTranslate(l10n.kr, targetLang);
  return {
    ...l10n,
    [targetLang]: translated,
  };
}

/** 단일 섹션의 모든 국문 문구를 대상 언어로 모의 번역(0.6초 동시 실행). 국문이 빈 칸은 건너뜀 */
export async function translateSection(
  section: PageSection,
  targetLang: LangCd
): Promise<PageSection> {
  switch (section.type) {
    case 'intro': {
      const [eyebrow, title, body] = await Promise.all([
        translateL10n(section.eyebrow, targetLang),
        translateL10n(section.title, targetLang),
        translateL10n(section.body, targetLang),
      ]);
      return { ...section, eyebrow, title, body };
    }
    case 'imageText': {
      const [title, body, imageAlt] = await Promise.all([
        translateL10n(section.title, targetLang),
        translateL10n(section.body, targetLang),
        translateL10n(section.imageAlt, targetLang),
      ]);
      return { ...section, title, body, imageAlt };
    }
    case 'levelCards': {
      const [title, description, cards] = await Promise.all([
        translateL10n(section.title, targetLang),
        translateL10n(section.description, targetLang),
        Promise.all(
          section.cards.map(async (c) => {
            const [level, name, condition, benefits] = await Promise.all([
              translateL10n(c.level, targetLang),
              translateL10n(c.name, targetLang),
              translateL10n(c.condition, targetLang),
              translateL10n(c.benefits, targetLang),
            ]);
            return { ...c, level, name, condition, benefits };
          })
        ),
      ]);
      return { ...section, title, description, cards };
    }
    case 'stepCards': {
      const [title, description, cards] = await Promise.all([
        translateL10n(section.title, targetLang),
        translateL10n(section.description, targetLang),
        Promise.all(
          section.cards.map(async (c) => {
            const [stepLabel, cTitle, body, note] = await Promise.all([
              translateL10n(c.stepLabel, targetLang),
              translateL10n(c.title, targetLang),
              translateL10n(c.body, targetLang),
              translateL10n(c.note, targetLang),
            ]);
            return { ...c, stepLabel, title: cTitle, body, note };
          })
        ),
      ]);
      return { ...section, title, description, cards };
    }
    case 'iconGrid': {
      const [title, description, items] = await Promise.all([
        translateL10n(section.title, targetLang),
        translateL10n(section.description, targetLang),
        Promise.all(
          section.items.map(async (it) => {
            const [label, text] = await Promise.all([
              translateL10n(it.label, targetLang),
              translateL10n(it.text, targetLang),
            ]);
            return { ...it, label, text };
          })
        ),
      ]);
      return { ...section, title, description, items };
    }
    case 'notice': {
      const [title, body] = await Promise.all([
        translateL10n(section.title, targetLang),
        translateL10n(section.body, targetLang),
      ]);
      return { ...section, title, body };
    }
    case 'button': {
      const label = await translateL10n(section.label, targetLang);
      return { ...section, label };
    }
    case 'quickLinks': {
      const items = await Promise.all(
        section.items.map(async (it) => {
          const label = await translateL10n(it.label, targetLang);
          return { ...it, label };
        })
      );
      return { ...section, items };
    }
    case 'table': {
      const [title, description, note, headers, rows] = await Promise.all([
        translateL10n(section.title, targetLang),
        translateL10n(section.description, targetLang),
        translateL10n(section.note, targetLang),
        Promise.all(section.headers.map((h) => translateL10n(h, targetLang))),
        Promise.all(
          section.rows.map(async (r) => {
            const cells = await Promise.all(
              r.cells.map((c) => translateL10n(c, targetLang))
            );
            return { ...r, cells };
          })
        ),
      ]);
      return { ...section, title, description, note, headers, rows };
    }
    case 'cardGroup': {
      const [title, description, cards] = await Promise.all([
        translateL10n(section.title, targetLang),
        translateL10n(section.description, targetLang),
        Promise.all(
          section.cards.map(async (c) => {
            const [imageAlt, cTitle, body, buttonLabel] = await Promise.all([
              translateL10n(c.imageAlt, targetLang),
              translateL10n(c.title, targetLang),
              translateL10n(c.body, targetLang),
              translateL10n(c.buttonLabel, targetLang),
            ]);
            return { ...c, imageAlt, title: cTitle, body, buttonLabel };
          })
        ),
      ]);
      return { ...section, title, description, cards };
    }
    case 'bannerSlide':
      return section;
    case 'partnerList':
    case 'eventList':
    case 'themeList': {
      const title = await translateL10n(section.title, targetLang);
      return { ...section, title };
    }
  }
}

/** 모든 섹션의 국문 문구를 대상 언어로 동시 모의 번역(0.6초) */
export async function translateAllSections(
  sections: readonly PageSection[],
  targetLang: LangCd
): Promise<PageSection[]> {
  return Promise.all(sections.map((sec) => translateSection(sec, targetLang)));
}

function mergeTranslatedL10n(
  current: L10n,
  translated: L10n,
  targetLang: LangCd
): L10n {
  // 번역 시작 시 국문이 비어 건너뛴 항목은 최신 값을 그대로 보존
  if (!translated.kr || !translated.kr.trim()) {
    return current;
  }
  return {
    ...current,
    [targetLang]: translated[targetLang],
  };
}

/**
 * 모의 자동 번역 결과(translated)에서 targetLang 문구만 최신 섹션(current)에 반영한다.
 * - 번역 도중(0.6초) 바뀐 배경·숨김·이미지·링크·옵션·다른 언어 문구·카드 순서/추가/삭제를 모두 보존한다.
 * - 카드·항목은 id로 매칭하며, 그사이 삭제된 카드는 건너뛰고 새로 추가된 카드는 그대로 둔다.
 */
export function mergeTranslatedSection(
  current: PageSection,
  translated: PageSection,
  targetLang: LangCd
): PageSection {
  if (current.type !== translated.type) {
    return current;
  }

  switch (current.type) {
    case 'intro': {
      const tr = translated as IntroSection;
      return {
        ...current,
        eyebrow: mergeTranslatedL10n(current.eyebrow, tr.eyebrow, targetLang),
        title: mergeTranslatedL10n(current.title, tr.title, targetLang),
        body: mergeTranslatedL10n(current.body, tr.body, targetLang),
      };
    }
    case 'imageText': {
      const tr = translated as ImageTextSection;
      return {
        ...current,
        title: mergeTranslatedL10n(current.title, tr.title, targetLang),
        body: mergeTranslatedL10n(current.body, tr.body, targetLang),
        imageAlt: mergeTranslatedL10n(current.imageAlt, tr.imageAlt, targetLang),
      };
    }
    case 'levelCards': {
      const tr = translated as LevelCardsSection;
      const trCards = new Map<string, LevelCard>(
        tr.cards.map((c) => [c.id, c])
      );
      return {
        ...current,
        title: mergeTranslatedL10n(current.title, tr.title, targetLang),
        description: mergeTranslatedL10n(
          current.description,
          tr.description,
          targetLang
        ),
        cards: current.cards.map((c) => {
          const tc = trCards.get(c.id);
          if (!tc) return c;
          return {
            ...c,
            level: mergeTranslatedL10n(c.level, tc.level, targetLang),
            name: mergeTranslatedL10n(c.name, tc.name, targetLang),
            condition: mergeTranslatedL10n(c.condition, tc.condition, targetLang),
            benefits: mergeTranslatedL10n(c.benefits, tc.benefits, targetLang),
          };
        }),
      };
    }
    case 'stepCards': {
      const tr = translated as StepCardsSection;
      const trCards = new Map<string, StepCard>(tr.cards.map((c) => [c.id, c]));
      return {
        ...current,
        title: mergeTranslatedL10n(current.title, tr.title, targetLang),
        description: mergeTranslatedL10n(
          current.description,
          tr.description,
          targetLang
        ),
        cards: current.cards.map((c) => {
          const tc = trCards.get(c.id);
          if (!tc) return c;
          return {
            ...c,
            stepLabel: mergeTranslatedL10n(c.stepLabel, tc.stepLabel, targetLang),
            title: mergeTranslatedL10n(c.title, tc.title, targetLang),
            body: mergeTranslatedL10n(c.body, tc.body, targetLang),
            note: mergeTranslatedL10n(c.note, tc.note, targetLang),
          };
        }),
      };
    }
    case 'iconGrid': {
      const tr = translated as IconGridSection;
      const trItems = new Map<string, IconItem>(
        tr.items.map((it) => [it.id, it])
      );
      return {
        ...current,
        title: mergeTranslatedL10n(current.title, tr.title, targetLang),
        description: mergeTranslatedL10n(
          current.description,
          tr.description,
          targetLang
        ),
        items: current.items.map((it) => {
          const ti = trItems.get(it.id);
          if (!ti) return it;
          return {
            ...it,
            label: mergeTranslatedL10n(it.label, ti.label, targetLang),
            text: mergeTranslatedL10n(it.text, ti.text, targetLang),
          };
        }),
      };
    }
    case 'notice': {
      const tr = translated as NoticeSection;
      return {
        ...current,
        title: mergeTranslatedL10n(current.title, tr.title, targetLang),
        body: mergeTranslatedL10n(current.body, tr.body, targetLang),
      };
    }
    case 'button': {
      const tr = translated as ButtonSection;
      return {
        ...current,
        label: mergeTranslatedL10n(current.label, tr.label, targetLang),
      };
    }
    case 'quickLinks': {
      const tr = translated as QuickLinksSection;
      const trItems = new Map<string, QuickLink>(
        tr.items.map((it) => [it.id, it])
      );
      return {
        ...current,
        items: current.items.map((it) => {
          const ti = trItems.get(it.id);
          if (!ti) return it;
          return {
            ...it,
            label: mergeTranslatedL10n(it.label, ti.label, targetLang),
          };
        }),
      };
    }
    case 'table': {
      const tr = translated as TableSection;
      const base = {
        ...current,
        title: mergeTranslatedL10n(current.title, tr.title, targetLang),
        description: mergeTranslatedL10n(
          current.description,
          tr.description,
          targetLang
        ),
        note: mergeTranslatedL10n(current.note, tr.note, targetLang),
      };
      // 번역을 시작했을 때와 지금의 열 수가 다르면 열 머리·칸 번역은 반영하지 않는다
      if (tr.headers.length !== current.headers.length) {
        return base;
      }
      const trRows = new Map<string, TableRow>(tr.rows.map((r) => [r.id, r]));
      return {
        ...base,
        headers: current.headers.map((h, i) =>
          mergeTranslatedL10n(h, tr.headers[i], targetLang)
        ),
        rows: current.rows.map((r) => {
          const trRow = trRows.get(r.id);
          if (!trRow || trRow.cells.length !== r.cells.length) return r;
          return {
            ...r,
            cells: r.cells.map((c, i) =>
              mergeTranslatedL10n(c, trRow.cells[i], targetLang)
            ),
          };
        }),
      };
    }
    case 'cardGroup': {
      const tr = translated as CardGroupSection;
      const trCards = new Map<string, GroupCard>(tr.cards.map((c) => [c.id, c]));
      return {
        ...current,
        title: mergeTranslatedL10n(current.title, tr.title, targetLang),
        description: mergeTranslatedL10n(
          current.description,
          tr.description,
          targetLang
        ),
        cards: current.cards.map((c) => {
          const tc = trCards.get(c.id);
          if (!tc) return c;
          return {
            ...c,
            imageAlt: mergeTranslatedL10n(c.imageAlt, tc.imageAlt, targetLang),
            title: mergeTranslatedL10n(c.title, tc.title, targetLang),
            body: mergeTranslatedL10n(c.body, tc.body, targetLang),
            buttonLabel: mergeTranslatedL10n(
              c.buttonLabel,
              tc.buttonLabel,
              targetLang
            ),
          };
        }),
      };
    }
    case 'bannerSlide':
      return current;
    case 'partnerList': {
      const tr = translated as PartnerListSection;
      return {
        ...current,
        title: mergeTranslatedL10n(current.title, tr.title, targetLang),
      };
    }
    case 'eventList': {
      const tr = translated as EventListSection;
      return {
        ...current,
        title: mergeTranslatedL10n(current.title, tr.title, targetLang),
      };
    }
    case 'themeList': {
      const tr = translated as ThemeListSection;
      return {
        ...current,
        title: mergeTranslatedL10n(current.title, tr.title, targetLang),
      };
    }
  }
}
