import type dayjs from 'dayjs';
import type {
  DetailType,
  LangCd,
  LinkTarget,
  MockVjContent,
  VjDgtBanner,
  VjDgtEvent,
  VjDgtThemeTravel,
  YN,
} from '../types';
import { chance, dtAtOffset, type SeedSeq, ymdOffset } from './random';

const LANG_PREFIX: Record<Exclude<LangCd, 'kr'>, string> = {
  en: 'EN',
  jp: 'JP',
  cn: 'ZH_CN',
  zh: 'ZH_TW',
};

const KR_BANNERS: Array<{
  name: string;
  subtitle: string;
  useYn: YN;
  period: 'active' | 'ended' | 'upcoming';
  target: LinkTarget;
}> = [
  {
    name: '나우다 디지털 관광증 발급하고 제주 혜택 받기',
    subtitle: '제휴처 QR 인증마다 제주사랑포인트가 쌓입니다',
    useYn: 'y',
    period: 'active',
    target: 'current',
  },
  {
    name: '겨울 제주 감귤 챌린지 미션 배지 오픈',
    subtitle: '지정 스팟 3곳 인증 시 한정 기념품 증정',
    useYn: 'y',
    period: 'active',
    target: 'new',
  },
  {
    name: '고향사랑 기부 포인트 신청 안내 (비노출)',
    subtitle: '탐나는 제주패스 인증하고 2,000P 적립받기',
    useYn: 'n',
    period: 'active',
    target: 'current',
  },
  {
    name: '가을 오름 페스티벌 특별 적립 (종료)',
    subtitle: '행사 기간 동안 인증 포인트 2배 적립',
    useYn: 'y',
    period: 'ended',
    target: 'current',
  },
  {
    name: '새해 첫 일출 스탬프 투어 사전 안내 (예정)',
    subtitle: '곧 시작되는 동쪽 해안 미션에 참여해 보세요',
    useYn: 'y',
    period: 'upcoming',
    target: 'new',
  },
];

const KR_THEMES = [
  '제주의 바다를 따라 달리는 서쪽 해안 드라이브',
  '초보 여행자도 쉽게 걷는 제주 오름 산책 코스',
  '감귤 향기 가득한 서귀포 농장·카페 하루 여행',
  '비 오는 날 더 좋은 제주 실내 전시·공방 투어',
  '아이와 함께 즐기는 제주 자연 체험 코스',
  '혼자 떠나기 좋은 조용한 동쪽 마을 책방·소품샵',
  '현지인이 추천하는 제주 향토 미식 로드',
  '노을이 아름다운 애월·협재 오후 산책길',
];

const EVENT_SPECS: Array<{
  titleKr: string;
  status: 'active' | 'upcoming' | 'ended';
  detailType: DetailType;
  useYn: YN;
  hasForeign: boolean;
}> = [
  {
    titleKr: '나우다 첫 QR 인증 환영 이벤트',
    status: 'active',
    detailType: 'content',
    useYn: 'y',
    hasForeign: true,
  },
  {
    titleKr: '제주 겨울 카페 스탬프 적립 프로모션',
    status: 'active',
    detailType: 'content',
    useYn: 'y',
    hasForeign: true,
  },
  {
    titleKr: '제주관광공사 공식 SNS 공유 이벤트',
    status: 'active',
    detailType: 'external',
    useYn: 'y',
    hasForeign: true,
  },
  {
    titleKr: '새해 첫 일출 명소 방문 인증 챌린지',
    status: 'upcoming',
    detailType: 'content',
    useYn: 'y',
    hasForeign: true,
  },
  {
    titleKr: '나우다 봄맞이 얼리버드 혜택 사전 신청',
    status: 'upcoming',
    detailType: 'external',
    useYn: 'y',
    hasForeign: false,
  },
  {
    titleKr: '가을 오름 탐방 더블 포인트 적립전',
    status: 'ended',
    detailType: 'content',
    useYn: 'y',
    hasForeign: true,
  },
  {
    titleKr: '추석 연휴 제주 제휴처 할인 페스타',
    status: 'ended',
    detailType: 'content',
    useYn: 'y',
    hasForeign: true,
  },
  {
    titleKr: '여름 해변 투명카약 체험 후기 이벤트',
    status: 'ended',
    detailType: 'content',
    useYn: 'y',
    hasForeign: false,
  },
  {
    titleKr: '나우다 리뉴얼 만족도 설문조사',
    status: 'ended',
    detailType: 'external',
    useYn: 'y',
    hasForeign: false,
  },
  {
    titleKr: '상반기 제휴처 방문 럭키드로우 (비노출)',
    status: 'ended',
    detailType: 'content',
    useYn: 'n',
    hasForeign: false,
  },
];

function makeEventHtml(title: string, tag?: string): string {
  const p = tag ? `[${tag}] ` : '';
  return `<p>${p}${title}에 참여해 주시는 나우다 회원을 위한 특별 안내입니다.</p><p>${p}이벤트 기간 내 제주 나우다 제휴처에서 QR 인증을 완료하면 자동으로 응모됩니다.</p><p>${p}자세한 참여 방법과 당첨자 발표 일정은 나우다 앱 공지사항을 확인해 주세요.</p>`;
}

export function buildMainAndEventSeed(
  rng: () => number,
  d0: dayjs.Dayjs,
  seq: SeedSeq,
  contents: MockVjContent[]
): {
  VJ_DGT_BANNER: VjDgtBanner[];
  VJ_DGT_THEME_TRAVEL: VjDgtThemeTravel[];
  VJ_DGT_EVENT: VjDgtEvent[];
} {
  // 1) 메인 배너 14건: KR 5, EN 3, JP 2, CN 2, ZH 2
  const banners: VjDgtBanner[] = [];
  let bannerImgIdx = 0;

  // KR 5건
  KR_BANNERS.forEach((spec, idx) => {
    const id = seq.next('BNR', 6);
    let stday: string;
    let fnsday: string;
    if (spec.period === 'ended') {
      stday = ymdOffset(d0, -90);
      fnsday = ymdOffset(d0, -5);
    } else if (spec.period === 'upcoming') {
      stday = ymdOffset(d0, 10);
      fnsday = ymdOffset(d0, 70);
    } else {
      stday = ymdOffset(d0, -40);
      fnsday = ymdOffset(d0, 90);
    }
    const created = dtAtOffset(rng, d0, -60, -2);
    banners.push({
      BANNERID: id,
      LANGCD: 'kr',
      BANNER_NAME: spec.name,
      BANNER_SUBTITLE: spec.subtitle,
      BANNER_IMAGE: `/dummy/banner-${(bannerImgIdx++ % 3) + 1}.svg`,
      STDAY: stday,
      FNSDAY: fnsday,
      LINK_VALUE: `https://example.com/nowda/banner/${id.toLowerCase()}`,
      LINK_TARGET: spec.target,
      SORT_ORDER: idx + 1,
      USEYN: spec.useYn,
      OWNER: 'admin',
      CREATED: created,
      MODIFIER: 'admin',
      CHANGED: created,
    });
  });

  // 외국어 배너: EN 3, JP 2, CN 2, ZH 2
  const foreignBannerCounts: Array<[Exclude<LangCd, 'kr'>, number]> = [
    ['en', 3],
    ['jp', 2],
    ['cn', 2],
    ['zh', 2],
  ];
  for (const [langCd, count] of foreignBannerCounts) {
    const tag = LANG_PREFIX[langCd];
    for (let i = 0; i < count; i++) {
      const base = KR_BANNERS[i % KR_BANNERS.length];
      const id = seq.next('BNR', 6);
      const created = dtAtOffset(rng, d0, -50, -3);
      banners.push({
        BANNERID: id,
        LANGCD: langCd,
        BANNER_NAME: `[${tag}] ${base.name}`,
        BANNER_SUBTITLE: `[${tag}] ${base.subtitle}`,
        BANNER_IMAGE: `/dummy/banner-${(bannerImgIdx++ % 3) + 1}.svg`,
        STDAY: ymdOffset(d0, -30),
        FNSDAY: ymdOffset(d0, 120),
        LINK_VALUE: `https://example.com/nowda/${langCd}/banner/${id.toLowerCase()}`,
        LINK_TARGET: i % 2 === 0 ? 'current' : 'new',
        SORT_ORDER: i + 1,
        USEYN: 'y',
        OWNER: 'admin',
        CREATED: created,
        MODIFIER: 'admin',
        CHANGED: created,
      });
    }
  }

  // 2) 테마여행 21건: KR 8, EN 4, JP 3, CN 3, ZH 3
  const themes: VjDgtThemeTravel[] = [];
  const themePool = [
    ...contents.filter((c) => c.CONTENTS_TYPE === '테마여행'),
    ...contents.filter((c) => c.CONTENTS_TYPE === '관광지'),
  ];
  let contentCursor = 0;

  const themeLangCounts: Array<[LangCd, number]> = [
    ['kr', 8],
    ['en', 4],
    ['jp', 3],
    ['cn', 3],
    ['zh', 3],
  ];

  for (const [langCd, count] of themeLangCounts) {
    for (let i = 0; i < count; i++) {
      const id = seq.next('THM', 6);
      const content = themePool[contentCursor % themePool.length];
      contentCursor += 1;

      const baseTitle = KR_THEMES[i % KR_THEMES.length];
      const title =
        langCd === 'kr' ? baseTitle : `[${LANG_PREFIX[langCd]}] ${baseTitle}`;
      const hasPeriod = chance(rng, 0.6);
      const created = dtAtOffset(rng, d0, -80, -3);

      themes.push({
        THEMEID: id,
        LANGCD: langCd,
        TITLE: title,
        CONTENTSID: content.CONTENTSID,
        STDAY: hasPeriod ? ymdOffset(d0, -45) : null,
        FNSDAY: hasPeriod ? ymdOffset(d0, 150) : null,
        LINK_TARGET: i % 3 === 0 ? 'new' : 'current',
        SORT_ORDER: i + 1,
        USEYN: langCd === 'kr' && i === 7 ? 'n' : 'y',
        OWNER: 'admin',
        CREATED: created,
        MODIFIER: 'admin',
        CHANGED: created,
      });
    }
  }

  // 3) 나우다 이벤트 10건: 진행중 3, 예정 2, 종료 5 / 본문 게시 7, 외부 URL 3 / 사용여부 N 1 / 외국어 6건
  const events: VjDgtEvent[] = EVENT_SPECS.map((spec, idx) => {
    const id = seq.next('EVT', 6);
    let stday: string;
    let fnsday: string;
    if (spec.status === 'active') {
      stday = ymdOffset(d0, -20 - idx * 3);
      fnsday = ymdOffset(d0, 25 + idx * 5);
    } else if (spec.status === 'upcoming') {
      stday = ymdOffset(d0, 12 + idx * 2);
      fnsday = ymdOffset(d0, 60 + idx * 4);
    } else {
      stday = ymdOffset(d0, -110 - idx * 4);
      fnsday = ymdOffset(d0, -10 - idx * 3);
    }

    const isContent = spec.detailType === 'content';
    const created = dtAtOffset(rng, d0, -120, -2);
    const fUse: YN = spec.hasForeign ? 'y' : 'n';

    return {
      EVENTID: id,
      TITLE_KR: spec.titleKr,
      DETAIL_TYPE: spec.detailType,
      STDAY: stday,
      FNSDAY: fnsday,
      LINK_VALUE: isContent ? null : `https://example.com/nowda/event/${id.toLowerCase()}`,
      LINK_TARGET: isContent ? 'current' : 'new',
      BANNER_IMAGE: `/dummy/event-${(idx % 3) + 1}.svg`,
      SORT_ORDER: idx + 1,
      USEYN: spec.useYn,
      TITLE_EN: spec.hasForeign ? `[EN] ${spec.titleKr}` : null,
      TITLE_JP: spec.hasForeign ? `[JP] ${spec.titleKr}` : null,
      TITLE_CN: spec.hasForeign ? `[ZH_CN] ${spec.titleKr}` : null,
      TITLE_ZH: spec.hasForeign ? `[ZH_TW] ${spec.titleKr}` : null,
      CONTENT_KR: isContent ? makeEventHtml(spec.titleKr) : null,
      CONTENT_EN: isContent && spec.hasForeign ? makeEventHtml(spec.titleKr, 'EN') : null,
      CONTENT_JP: isContent && spec.hasForeign ? makeEventHtml(spec.titleKr, 'JP') : null,
      CONTENT_CN: isContent && spec.hasForeign ? makeEventHtml(spec.titleKr, 'ZH_CN') : null,
      CONTENT_ZH: isContent && spec.hasForeign ? makeEventHtml(spec.titleKr, 'ZH_TW') : null,
      USEYN_KR: 'y',
      USEYN_EN: fUse,
      USEYN_JP: fUse,
      USEYN_CN: fUse,
      USEYN_ZH: fUse,
      OWNER: 'admin',
      CREATED: created,
      MODIFIER: 'admin',
      CHANGED: created,
    };
  });

  return {
    VJ_DGT_BANNER: banners,
    VJ_DGT_THEME_TRAVEL: themes,
    VJ_DGT_EVENT: events,
  };
}
