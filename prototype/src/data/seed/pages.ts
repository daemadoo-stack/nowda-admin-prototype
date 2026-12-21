import type dayjs from 'dayjs';
import {
  emptyL10n,
  emptyLangItems,
  type BannerItem,
  type IconItem,
  type ImageTextSection,
  type L10n,
  type LangItems,
  type LevelCardsSection,
  type PageData,
  type PageSection,
  type StepCardsSection,
  type ThemeItem,
} from '../pageSchema';
import type { LangCd, NwdPage, NwdPageRevision } from '../types';
import type { BannerSeedDraft, ThemeSeedDraft } from './main';
import type { SeedSeq } from './random';

const GUIDE_LANGS: LangCd[] = ['kr', 'en'];
const MAIN_LANGS: LangCd[] = ['kr', 'en', 'jp', 'cn', 'zh'];

function materializeLangItems<D extends Record<string, unknown>>(
  drafts: LangItems<D>,
  startNum: number,
  langsToCopy: readonly LangCd[]
): LangItems<D & { id: string }> {
  const result = emptyLangItems<D & { id: string }>();
  let num = startNum;
  for (const lang of MAIN_LANGS) {
    if (!langsToCopy.includes(lang)) continue;
    result[lang] = drafts[lang].map((draft) => ({
      id: `itm_${num++}`,
      ...draft,
    }));
  }
  return result;
}

function makeL10n(kr: string | null, langs: readonly LangCd[]): L10n {
  if (kr === null) return emptyL10n();
  return {
    kr,
    en: langs.includes('en') ? `[EN] ${kr}` : null,
    jp: langs.includes('jp') ? `[JP] ${kr}` : null,
    cn: langs.includes('cn') ? `[ZH_CN] ${kr}` : null,
    zh: langs.includes('zh') ? `[ZH_TW] ${kr}` : null,
  };
}

function clonePageData(data: PageData): PageData {
  return JSON.parse(JSON.stringify(data)) as PageData;
}

function buildGuideSections(opts: {
  levelTitleKr: string;
  step2TitleKr: string;
  includeNotice: boolean;
}): PageSection[] {
  const langs = GUIDE_LANGS;

  const iconLabels = [
    '관광지 인증',
    '체험 인증',
    '맛집 인증',
    '카페 인증',
    '쇼핑 인증',
    '배지 획득',
    '미션 참여',
    '이벤트 참여',
    '고향사랑 기부',
    '축제 현장 인증',
    '친구에게 소개',
    '꾸준한 방문',
  ];

  const iconItems: IconItem[] = iconLabels.map((label, idx) => ({
    id: `itm_${idx + 7}`,
    icon: `/dummy/guide-icon-${idx + 1}.svg`,
    label: makeL10n(label, langs),
    text: idx < 4 ? makeL10n(`${label}으로 포인트를 받아요.`, langs) : emptyL10n(),
  }));

  const sections: PageSection[] = [
    {
      id: 'sec_1',
      type: 'imageText',
      hidden: false,
      background: 'white',
      title: makeL10n('제주 여행의 새로운 방법, 나우다 멤버십', langs),
      body: makeL10n(
        '디지털 관광증 하나로 제주 곳곳의 제휴처 혜택을 받아 보세요.\n인증할수록 레벨이 오르고 혜택이 커집니다.',
        langs
      ),
      image: '/dummy/guide-intro.svg',
      imageAlt: makeL10n('나우다 멤버십 소개 그림', langs),
      imagePosition: 'right',
    },
    {
      id: 'sec_2',
      type: 'imageText',
      hidden: false,
      background: 'tint',
      title: makeL10n("'나우다'란?", langs),
      body: makeL10n(
        "'나우다'는 제주 여행자를 위한 디지털 관광증입니다.\n앱에서 발급받고 제휴처 QR을 인증하면 혜택과 포인트를 받습니다.",
        langs
      ),
      image: '/dummy/guide-about.svg',
      imageAlt: makeL10n('디지털 관광증 그림', langs),
      imagePosition: 'left',
    },
    {
      id: 'sec_3',
      type: 'levelCards',
      hidden: false,
      background: 'white',
      title: makeL10n(opts.levelTitleKr, langs),
      description: makeL10n('인증 횟수에 따라 레벨이 오릅니다.', langs),
      cards: [
        {
          id: 'itm_1',
          level: makeL10n('Level 1', langs),
          name: makeL10n('새싹 여행자', langs),
          condition: makeL10n('가입하면 바로', langs),
          benefits: makeL10n('제휴처 1단계 혜택', langs),
          image: '/dummy/guide-level-1.svg',
        },
        {
          id: 'itm_2',
          level: makeL10n('Level 2', langs),
          name: makeL10n('오름 여행자', langs),
          condition: makeL10n('QR 인증 3회', langs),
          benefits: makeL10n('제휴처 2단계 혜택\n관광지 입장료 감면', langs),
          image: '/dummy/guide-level-2.svg',
        },
        {
          id: 'itm_3',
          level: makeL10n('Level 3', langs),
          name: makeL10n('한라 여행자', langs),
          condition: makeL10n('QR 인증 9회', langs),
          benefits: makeL10n('특별 쿠폰\n배지 보상 포인트 추가', langs),
          image: '/dummy/guide-level-3.svg',
        },
      ],
    },
    {
      id: 'sec_4',
      type: 'stepCards',
      hidden: false,
      background: 'tint',
      title: makeL10n('이렇게 이용해요', langs),
      description: emptyL10n(),
      cards: [
        {
          id: 'itm_4',
          stepLabel: makeL10n('Step 1', langs),
          title: makeL10n('앱에서 관광증 발급', langs),
          body: makeL10n('나우다 앱을 설치하고 디지털 관광증을 발급받습니다.', langs),
          note: makeL10n('* 외국인은 이메일로 가입할 수 있습니다.', langs),
          image: '/dummy/guide-step-1.svg',
        },
        {
          id: 'itm_5',
          stepLabel: makeL10n('Step 2', langs),
          title: makeL10n(opts.step2TitleKr, langs),
          body: makeL10n('제휴처에 놓인 나우다 QR을 앱으로 찍습니다.', langs),
          note: emptyL10n(),
          image: '/dummy/guide-step-2.svg',
        },
        {
          id: 'itm_6',
          stepLabel: makeL10n('Step 3', langs),
          title: makeL10n('혜택과 포인트 받기', langs),
          body: makeL10n('인증하면 바로 혜택을 받고 포인트가 쌓입니다.', langs),
          note: makeL10n('* 혜택은 제휴처마다 다릅니다.', langs),
          image: '/dummy/guide-step-3.svg',
        },
      ],
    },
    {
      id: 'sec_5',
      type: 'iconGrid',
      hidden: false,
      background: 'white',
      title: makeL10n('이렇게 즐겨요', langs),
      description: makeL10n('여러 방법으로 포인트를 쌓을 수 있어요.', langs),
      columns: 4,
      items: iconItems,
    },
  ];

  if (opts.includeNotice) {
    sections.push({
      id: 'sec_6',
      type: 'notice',
      hidden: true,
      background: 'white',
      title: makeL10n('앱 점검 안내', langs),
      body: makeL10n(
        '매주 수요일 02:00~04:00에는 앱 점검으로 인증이 잠시 멈출 수 있습니다.',
        langs
      ),
      tone: 'warning',
    });
  }

  return sections;
}

/**
 * 이용안내 게시본 #2·작성 중 데이터 (T32): 운영 페이지 구성에 가깝게
 * 배너 → 바로가기 → 소개 문단 2 → 레벨 카드(초록) → 단계 카드(어두운 색) → '이렇게 즐겨요' → … → 점검 안내(숨김).
 * 레벨 카드·단계 카드와 소개 문단 문구는 옛 구성(buildGuideSections)의 sec_1~sec_4를 그대로 쓴다.
 */
function buildGuideSectionsV2(opts: {
  levelTitleKr: string;
  step2TitleKr: string;
  bannerSeeds: LangItems<BannerSeedDraft>;
}): PageSection[] {
  const langs = GUIDE_LANGS;
  const old = buildGuideSections({ ...opts, includeNotice: false });
  const oldIntro = old.find((s): s is ImageTextSection => s.id === 'sec_1');
  const oldAbout = old.find((s): s is ImageTextSection => s.id === 'sec_2');
  const oldLevel = old.find((s): s is LevelCardsSection => s.id === 'sec_3');
  const oldStep = old.find((s): s is StepCardsSection => s.id === 'sec_4');
  if (!oldIntro || !oldAbout || !oldLevel || !oldStep) {
    throw new Error('seed: 이용안내 옛 구성 sec_1~sec_4를 찾을 수 없습니다');
  }

  const badgeIcons = ['누적 10곳', '누적 25곳', '누적 50곳'];
  const themeIcons = [
    '헤리티지 1단계',
    '헤리티지 2단계',
    '웰니스 1단계',
    '웰니스 2단계',
    '로컬 1단계',
    '로컬 2단계',
  ];

  return [
    {
      id: 'sec_7',
      type: 'bannerSlide',
      hidden: false,
      background: 'white',
      maxCount: null,
      autoplay: true,
      intervalSec: 5,
      langItems: materializeLangItems<BannerSeedDraft>(
        opts.bannerSeeds,
        38,
        GUIDE_LANGS
      ) as LangItems<BannerItem>,
    },
    {
      id: 'sec_8',
      type: 'quickLinks',
      hidden: false,
      background: 'white',
      items: [
        { id: 'itm_19', label: makeL10n('나우다', langs), url: '/kr/nowda', target: 'current' },
        {
          id: 'itm_20',
          label: makeL10n('나우다 이용안내', langs),
          url: '/kr/nowda/guide',
          target: 'current',
        },
        {
          id: 'itm_21',
          label: makeL10n('나우다 혜택', langs),
          url: '/kr/nowda/benefit',
          target: 'current',
        },
        {
          id: 'itm_22',
          label: makeL10n('이벤트', langs),
          url: '/kr/nowda/event',
          target: 'current',
        },
      ],
    },
    {
      id: 'sec_9',
      type: 'intro',
      hidden: false,
      background: 'tint',
      eyebrow: makeL10n('나우다 멤버십', langs),
      title: oldIntro.title,
      body: oldIntro.body,
      align: 'center',
      backgroundImage: '/dummy/guide-bg-1.svg',
      backgroundTextTone: 'dark',
    },
    {
      id: 'sec_10',
      type: 'intro',
      hidden: false,
      background: 'yellow',
      eyebrow: emptyL10n(),
      title: oldAbout.title,
      body: oldAbout.body,
      align: 'center',
      backgroundImage: null,
      backgroundTextTone: 'light',
    },
    { ...oldLevel, background: 'green' },
    { ...oldStep, background: 'dark' },
    {
      id: 'sec_11',
      type: 'intro',
      hidden: false,
      background: 'yellow',
      eyebrow: emptyL10n(),
      title: makeL10n('이렇게 즐겨요', langs),
      body: makeL10n('나우다로 포인트를 쌓고, 미션에 참여하고, 배지를 모아 보세요.', langs),
      align: 'center',
      backgroundImage: null,
      backgroundTextTone: 'light',
    },
    {
      id: 'sec_12',
      type: 'cardGroup',
      hidden: false,
      background: 'yellow',
      title: makeL10n('나우다를 즐기는 세 가지 방법', langs),
      description: emptyL10n(),
      columns: 3,
      cards: [
        {
          id: 'itm_23',
          image: '/dummy/guide-step-1.svg',
          imageAlt: makeL10n('포인트 쌓기 그림', langs),
          title: makeL10n('포인트 쌓기', langs),
          body: makeL10n(
            '제휴처 인증, 고향사랑기부제 참여, 탐나는전 사용으로 포인트가 쌓여요.',
            langs
          ),
          buttonLabel: emptyL10n(),
          buttonUrl: null,
          buttonTarget: 'current',
        },
        {
          id: 'itm_24',
          image: '/dummy/guide-step-2.svg',
          imageAlt: makeL10n('미션챌린지 그림', langs),
          title: makeL10n('미션챌린지 참여하기', langs),
          body: makeL10n('정해진 코스와 이벤트 미션을 완료하면 리워드를 드려요.', langs),
          buttonLabel: makeL10n('미션챌린지 보기', langs),
          buttonUrl: '/kr/nowda/event',
          buttonTarget: 'current',
        },
        {
          id: 'itm_25',
          image: '/dummy/guide-step-3.svg',
          imageAlt: makeL10n('배지 그림', langs),
          title: makeL10n('배지 모으기', langs),
          body: makeL10n('여러 제휴처를 인증하면 누적 배지와 테마 배지를 받을 수 있어요.', langs),
          buttonLabel: makeL10n('내 배지 보기', langs),
          buttonUrl: '/kr/nowda/mypage?tab=badges',
          buttonTarget: 'current',
        },
      ],
    },
    {
      id: 'sec_13',
      type: 'table',
      hidden: false,
      background: 'yellow',
      title: makeL10n('포인트 적립 기준', langs),
      description: emptyL10n(),
      headers: [makeL10n('적립 활동', langs), makeL10n('적립 포인트', langs)],
      rows: [
        {
          id: 'itm_26',
          cells: [
            makeL10n('제휴처 QR 인증', langs),
            makeL10n('제휴처마다 정한 포인트(기본 200P)', langs),
          ],
        },
        {
          id: 'itm_27',
          cells: [makeL10n('고향사랑기부제 참여', langs), makeL10n('2,000P', langs)],
        },
        {
          id: 'itm_28',
          cells: [
            makeL10n('탐나는전 사용\n건별 1만 원 이상 결제', langs),
            makeL10n('100P(연 20회까지)', langs),
          ],
        },
      ],
      note: makeL10n('포인트 사용처와 유효기간은 나우다 앱 공지를 확인하세요.', langs),
    },
    {
      id: 'sec_14',
      type: 'notice',
      hidden: false,
      background: 'yellow',
      title: makeL10n('고향사랑기부제란?', langs),
      body: makeL10n(
        '고향이나 응원하고 싶은 지역에 기부하면 세액 공제와 답례품을 받는 제도입니다. 기부 내역을 확인하면 나우다 포인트를 드립니다.',
        langs
      ),
      tone: 'info',
    },
    {
      id: 'sec_15',
      type: 'notice',
      hidden: false,
      background: 'yellow',
      title: makeL10n('탐나는전이란?', langs),
      body: makeL10n(
        '제주 지역 화폐입니다. 나우다와 연계한 뒤 탐나는전으로 결제하면 포인트가 쌓입니다.',
        langs
      ),
      tone: 'info',
    },
    {
      id: 'sec_16',
      type: 'iconGrid',
      hidden: false,
      background: 'yellow',
      title: makeL10n('나우다 배지', langs),
      description: makeL10n('제휴처를 많이 인증할수록 높은 배지를 받아요.', langs),
      columns: 3,
      items: badgeIcons.map((label, idx) => ({
        id: `itm_${idx + 29}`,
        icon: `/dummy/guide-icon-${idx + 1}.svg`,
        label: makeL10n(label, langs),
        text: emptyL10n(),
      })),
    },
    {
      id: 'sec_17',
      type: 'iconGrid',
      hidden: false,
      background: 'yellow',
      title: makeL10n('테마 배지', langs),
      description: makeL10n('테마별 제휴처를 인증하면 단계별 배지를 받아요.', langs),
      columns: 6,
      items: themeIcons.map((label, idx) => ({
        id: `itm_${idx + 32}`,
        icon: `/dummy/guide-icon-${idx + 4}.svg`,
        label: makeL10n(label, langs),
        text: emptyL10n(),
      })),
    },
    {
      id: 'sec_6',
      type: 'notice',
      hidden: true,
      background: 'white',
      title: makeL10n('앱 점검 안내', langs),
      body: makeL10n(
        '매주 수요일 02:00~04:00에는 앱 점검으로 인증이 잠시 멈출 수 있습니다.',
        langs
      ),
      tone: 'warning',
    },
  ];
}

function buildMainData(
  bannerSeeds: LangItems<BannerSeedDraft>,
  themeSeeds: LangItems<ThemeSeedDraft>
): PageData {
  const langs = MAIN_LANGS;
  const sections: PageSection[] = [
    {
      id: 'sec_1',
      type: 'bannerSlide',
      hidden: false,
      background: 'white',
      maxCount: null,
      autoplay: true,
      intervalSec: 5,
      langItems: materializeLangItems<BannerSeedDraft>(
        bannerSeeds,
        5,
        MAIN_LANGS
      ) as LangItems<BannerItem>,
    },
    {
      id: 'sec_2',
      type: 'quickLinks',
      hidden: false,
      background: 'white',
      items: [
        {
          id: 'itm_4',
          label: makeL10n('나우다', langs),
          url: '/kr/nowda',
          target: 'current',
        },
        {
          id: 'itm_1',
          label: makeL10n('나우다 이용안내', langs),
          url: '/kr/nowda/guide',
          target: 'current',
        },
        {
          id: 'itm_2',
          label: makeL10n('나우다 혜택', langs),
          url: '/kr/nowda/benefit',
          target: 'current',
        },
        {
          id: 'itm_3',
          label: makeL10n('이벤트', langs),
          url: '/kr/nowda/event',
          target: 'current',
        },
      ],
    },
    {
      id: 'sec_3',
      type: 'partnerList',
      hidden: false,
      background: 'white',
      title: makeL10n('나우다 혜택', langs),
      categories: [],
      sort: 'popular',
      showSortTabs: true,
      count: 10,
      more: { show: true, url: '/kr/nowda/benefit' },
    },
    {
      id: 'sec_4',
      type: 'eventList',
      hidden: false,
      background: 'dark',
      title: makeL10n('나우다 이벤트', langs),
      count: 5,
      autoplay: true,
      more: { show: true, url: '/kr/nowda/event' },
    },
    {
      id: 'sec_5',
      type: 'themeList',
      hidden: false,
      background: 'tint',
      title: makeL10n('나우다 테마여행', langs),
      count: 8,
      more: { show: true, url: '/kr/nowda/theme' },
      langItems: materializeLangItems<ThemeSeedDraft>(
        themeSeeds,
        19,
        MAIN_LANGS
      ) as LangItems<ThemeItem>,
    },
    {
      id: 'sec_6',
      type: 'notice',
      hidden: true,
      background: 'white',
      title: makeL10n('연휴 기간 운영 안내', langs),
      body: makeL10n(
        '연휴 기간에는 일부 제휴처 운영 시간이 달라질 수 있습니다.',
        langs
      ),
      tone: 'info',
    },
  ];

  return {
    schemaVersion: 1,
    langs: [...langs],
    sections,
  };
}

function dtAt(d0: dayjs.Dayjs, offsetDays: number, time: string): string {
  return `${d0.add(offsetDays, 'day').format('YYYY-MM-DD')} ${time}`;
}

/**
 * 페이지 관리 시드 데이터 생성 (기획서 6.19·7.6·7.8절, T18):
 * - NWD_PAGE 2건: nowda-guide('나우다 이용안내'), nowda-main('나우다 메인')
 * - NWD_PAGE_REVISION 3건: PRV00000001(guide #1), PRV00000002(main #1), PRV00000003(guide #2)
 */
export function buildPagesSeed(
  d0: dayjs.Dayjs,
  seq: SeedSeq,
  bannerSeeds: LangItems<BannerSeedDraft>,
  themeSeeds: LangItems<ThemeSeedDraft>
): {
  NWD_PAGE: NwdPage[];
  NWD_PAGE_REVISION: NwdPageRevision[];
} {
  const guideRev1Data: PageData = {
    schemaVersion: 1,
    langs: [...GUIDE_LANGS],
    sections: buildGuideSections({
      levelTitleKr: '레벨별 혜택',
      step2TitleKr: '제휴처 QR 찍기',
      includeNotice: false,
    }),
  };

  const guideRev2Data: PageData = {
    schemaVersion: 1,
    langs: [...GUIDE_LANGS],
    sections: buildGuideSectionsV2({
      levelTitleKr: '레벨별 혜택',
      step2TitleKr: '제휴처에서 QR 인증',
      bannerSeeds,
    }),
  };

  const guideDraftData: PageData = {
    schemaVersion: 1,
    langs: [...GUIDE_LANGS],
    sections: buildGuideSectionsV2({
      levelTitleKr: '레벨이 오를수록 커지는 혜택',
      step2TitleKr: '제휴처에서 QR 인증',
      bannerSeeds,
    }),
  };

  const mainRev1Data = buildMainData(bannerSeeds, themeSeeds);
  const mainDraftData = clonePageData(mainRev1Data);

  const revGuide1Id = seq.next('PRV', 8); // PRV00000001
  const revMain1Id = seq.next('PRV', 8);  // PRV00000002
  const revGuide2Id = seq.next('PRV', 8); // PRV00000003

  const NWD_PAGE_REVISION: NwdPageRevision[] = [
    {
      REVID: revGuide1Id,
      PAGEID: 'nowda-guide',
      REV_NO: 1,
      DATA: guideRev1Data,
      PUBLISHED_AT: dtAt(d0, -45, '10:00:00'),
      PUBLISHED_BY: 'admin',
      MEMO: '최초 게시',
      RESTORED_FROM_REV: null,
    },
    {
      REVID: revMain1Id,
      PAGEID: 'nowda-main',
      REV_NO: 1,
      DATA: mainRev1Data,
      PUBLISHED_AT: dtAt(d0, -30, '11:00:00'),
      PUBLISHED_BY: 'admin',
      MEMO: '메인 페이지 블록 전환',
      RESTORED_FROM_REV: null,
    },
    {
      REVID: revGuide2Id,
      PAGEID: 'nowda-guide',
      REV_NO: 2,
      DATA: guideRev2Data,
      PUBLISHED_AT: dtAt(d0, -7, '15:30:00'),
      PUBLISHED_BY: 'operator',
      MEMO: '단계 카드 문구 수정, 점검 안내(숨김) 추가',
      RESTORED_FROM_REV: null,
    },
  ];

  const guideDraftChanged = dtAt(d0, -1, '16:40:00');
  const mainDraftChanged = dtAt(d0, -30, '11:00:00');

  const NWD_PAGE: NwdPage[] = [
    {
      PAGEID: 'nowda-guide',
      PAGE_NAME: '나우다 이용안내',
      DESCRIPTION: '나우다 이용안내 웹 페이지',
      DRAFT_DATA: guideDraftData,
      DRAFT_CHANGED: guideDraftChanged,
      PUBLISHED_REV: 2,
      USEYN: 'y',
      OWNER: 'admin',
      CREATED: dtAt(d0, -46, '09:00:00'),
      MODIFIER: 'admin',
      CHANGED: guideDraftChanged,
    },
    {
      PAGEID: 'nowda-main',
      PAGE_NAME: '나우다 메인',
      DESCRIPTION: '나우다 메인 웹 페이지',
      DRAFT_DATA: mainDraftData,
      DRAFT_CHANGED: mainDraftChanged,
      PUBLISHED_REV: 1,
      USEYN: 'y',
      OWNER: 'admin',
      CREATED: dtAt(d0, -31, '09:00:00'),
      MODIFIER: 'admin',
      CHANGED: mainDraftChanged,
    },
  ];

  return { NWD_PAGE, NWD_PAGE_REVISION };
}
