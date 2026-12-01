import type dayjs from 'dayjs';
import type { NwdTermsVersion, YN } from '../types';
import { type SeedSeq, ymdOffset } from './random';

type ForeignKey = 'EN' | 'JP' | 'CN' | 'ZH';
type ForeignTab = 'EN' | 'JP' | 'ZH_CN' | 'ZH_TW';

const FOREIGN_TABS: Record<ForeignKey, ForeignTab> = {
  EN: 'EN',
  JP: 'JP',
  CN: 'ZH_CN',
  ZH: 'ZH_TW',
};

const ALL_FOREIGN: readonly ForeignKey[] = ['EN', 'JP', 'CN', 'ZH'];

type Article = readonly [heading: string, body: string];

function buildKoHtml(articles: readonly Article[]): string {
  return articles.map(([h, b]) => `<h3>${h}</h3><p>${b}</p>`).join('');
}

function buildForeignHtml(articles: readonly Article[], tab: ForeignTab): string {
  return articles.map(([h, b]) => `<h3>[${tab}] ${h}</h3><p>[${tab}] ${b}</p>`).join('');
}

const TITLES: Record<'service' | 'privacy' | 'location' | 'marketing', string> = {
  service: '나우다 이용약관',
  privacy: '나우다 개인정보 처리방침',
  location: '나우다 위치정보 이용약관',
  marketing: '나우다 마케팅 정보 수신 동의',
};

type SeedTermSpec = {
  termsType: 'service' | 'privacy' | 'location' | 'marketing';
  versionNo: number;
  effectOffset: number;
  confirmYn: YN;
  useYn: YN;
  baseIdx: number | null; // 0-based index into specs, or null
  summary: string;
  articles: readonly Article[];
  foreignLangs: readonly ForeignKey[];
  customTimes?: { createdOffset: number; changedOffset: number; time: string };
};

/**
 * 기획서 7.6절·T16 2절 NWD_TERMS_VERSION 시드 11건 (TMV000001~TMV000011)
 * - 모든 조항 문구는 지어낸 가상 더미
 * - D0 = 시드 기준일, 날짜는 D0 상대값
 */
export function buildTermsSeed(d0: dayjs.Dayjs, seq: SeedSeq): NwdTermsVersion[] {
  const baseDay = d0.startOf('day');

  // 이용약관 조항
  const svcV1: readonly Article[] = [
    ['제1조(목적)', '이 약관은 나우다 디지털 관광증 서비스의 이용 조건과 절차를 정합니다.'],
    ['제2조(정의)', "'회원'은 이 약관에 동의하고 디지털 관광증을 발급받은 사람을 말합니다."],
    ['제3조(서비스 내용)', '회원은 제휴처 QR 인증, 혜택 확인, 배지 획득 기능을 이용할 수 있습니다.'],
  ];
  const svcV2: readonly Article[] = [
    svcV1[0],
    svcV1[1],
    ['제3조(서비스 내용)', '회원은 제휴처 QR 인증, 혜택·쿠폰 확인, 배지 획득 기능을 이용할 수 있습니다.'],
    ['제4조(포인트)', 'QR 인증으로 받은 포인트는 적립일부터 1년 동안 쓸 수 있습니다.'],
  ];
  const svcV3: readonly Article[] = [
    svcV2[0],
    svcV2[1],
    svcV2[2],
    ['제4조(포인트)', 'QR 인증으로 받은 포인트는 적립일부터 2년 동안 쓸 수 있습니다.'],
    ['제5조(회원 탈퇴)', '회원은 앱 설정에서 언제든지 탈퇴할 수 있습니다.'],
  ];

  // 개인정보 처리방침 조항
  const prvV1: readonly Article[] = [
    ['제1조(수집 항목)', '이름, 출생연도, 성별, 연락처를 수집합니다.'],
    ['제2조(이용 목적)', '디지털 관광증 발급과 혜택 제공에 씁니다.'],
    ['제3조(보관 기간)', '탈퇴할 때까지 보관합니다.'],
  ];
  const prvV2: readonly Article[] = [
    ['제1조(수집 항목)', '이름, 출생연도, 성별, 연락처, 거주 지역을 수집합니다.'],
    prvV1[1],
    prvV1[2],
  ];
  const prvV3: readonly Article[] = [
    prvV2[0],
    prvV2[1],
    ['제3조(보관 기간)', '탈퇴한 날부터 30일 안에 파기합니다.'],
    ['제4조(제3자 제공)', '법령에 정한 경우가 아니면 다른 곳에 제공하지 않습니다.'],
  ];
  const prvV5: readonly Article[] = [
    ...prvV3,
    ['제5조(문의처)', '개인정보 문의는 나우다 고객센터(가상)로 합니다.'],
  ];

  // 위치정보 이용약관 조항
  const locV1: readonly Article[] = [
    ['제1조(목적)', 'QR 인증에 필요한 위치정보 이용을 정합니다.'],
    ['제2조(이용 범위)', '인증하는 순간의 위치만 확인하고 저장하지 않습니다.'],
  ];

  // 마케팅 정보 수신 동의 조항
  const mktV1: readonly Article[] = [
    ['제1조(수신 내용)', '이벤트·혜택 소식을 앱 알림으로 보냅니다.'],
  ];
  const mktV2: readonly Article[] = [
    ['제1조(수신 내용)', '이벤트·혜택 소식을 앱 알림과 문자로 보냅니다.'],
    ['제2조(철회)', '앱 설정에서 언제든지 수신을 끌 수 있습니다.'],
  ];

  const specs: readonly SeedTermSpec[] = [
    // TMV000001: service v1 (종료)
    {
      termsType: 'service',
      versionNo: 1,
      effectOffset: -400,
      confirmYn: 'y',
      useYn: 'y',
      baseIdx: null,
      summary: '최초 제정',
      articles: svcV1,
      foreignLangs: ALL_FOREIGN,
    },
    // TMV000002: service v2 (시행 중)
    {
      termsType: 'service',
      versionNo: 2,
      effectOffset: -120,
      confirmYn: 'y',
      useYn: 'y',
      baseIdx: 0,
      summary: '쿠폰 확인 추가, 포인트 조항 신설',
      articles: svcV2,
      foreignLangs: ALL_FOREIGN,
    },
    // TMV000003: service v3 (시행 예정)
    {
      termsType: 'service',
      versionNo: 3,
      effectOffset: 20,
      confirmYn: 'y',
      useYn: 'y',
      baseIdx: 1,
      summary: '포인트 유효기간 2년으로 연장, 탈퇴 조항 추가',
      articles: svcV3,
      foreignLangs: ALL_FOREIGN,
    },
    // TMV000004: privacy v1 (종료)
    {
      termsType: 'privacy',
      versionNo: 1,
      effectOffset: -500,
      confirmYn: 'y',
      useYn: 'y',
      baseIdx: null,
      summary: '최초 제정',
      articles: prvV1,
      foreignLangs: ALL_FOREIGN,
    },
    // TMV000005: privacy v2 (종료)
    {
      termsType: 'privacy',
      versionNo: 2,
      effectOffset: -200,
      confirmYn: 'y',
      useYn: 'y',
      baseIdx: 3,
      summary: '수집 항목에 거주 지역 추가',
      articles: prvV2,
      foreignLangs: ALL_FOREIGN,
    },
    // TMV000006: privacy v3 (시행 중)
    {
      termsType: 'privacy',
      versionNo: 3,
      effectOffset: -30,
      confirmYn: 'y',
      useYn: 'y',
      baseIdx: 4,
      summary: '파기 시점 명시, 제3자 제공 조항 신설',
      articles: prvV3,
      foreignLangs: ALL_FOREIGN,
    },
    // TMV000007: privacy v4 (삭제됨)
    {
      termsType: 'privacy',
      versionNo: 4,
      effectOffset: 40,
      confirmYn: 'n',
      useYn: 'n',
      baseIdx: 5,
      summary: '잘못 만든 초안',
      articles: prvV3,
      foreignLangs: [],
      customTimes: { createdOffset: -12, changedOffset: -10, time: '09:00:00' },
    },
    // TMV000008: privacy v5 (작성 중)
    {
      termsType: 'privacy',
      versionNo: 5,
      effectOffset: 45,
      confirmYn: 'n',
      useYn: 'y',
      baseIdx: 5,
      summary: '문의처 조항 추가',
      articles: prvV5,
      foreignLangs: [],
      customTimes: { createdOffset: -3, changedOffset: -3, time: '09:00:00' },
    },
    // TMV000009: location v1 (시행 중, ZH_TW 없음)
    {
      termsType: 'location',
      versionNo: 1,
      effectOffset: -300,
      confirmYn: 'y',
      useYn: 'y',
      baseIdx: null,
      summary: '최초 제정',
      articles: locV1,
      foreignLangs: ['EN', 'JP', 'CN'],
    },
    // TMV000010: marketing v1 (종료)
    {
      termsType: 'marketing',
      versionNo: 1,
      effectOffset: -250,
      confirmYn: 'y',
      useYn: 'y',
      baseIdx: null,
      summary: '최초 제정',
      articles: mktV1,
      foreignLangs: ALL_FOREIGN,
    },
    // TMV000011: marketing v2 (시행 중, EN만)
    {
      termsType: 'marketing',
      versionNo: 2,
      effectOffset: -60,
      confirmYn: 'y',
      useYn: 'y',
      baseIdx: 9,
      summary: '문자 수신 추가, 철회 조항 신설',
      articles: mktV2,
      foreignLangs: ['EN'],
    },
  ];

  const rows: NwdTermsVersion[] = [];

  for (const spec of specs) {
    const tmvid = seq.next('TMV', 6);
    const effectDay = ymdOffset(baseDay, spec.effectOffset);
    const titleKr = TITLES[spec.termsType];
    const contentKr = buildKoHtml(spec.articles);
    const hasForeign = (k: ForeignKey) => spec.foreignLangs.includes(k);

    let confirmedAt: string | null = null;
    let confirmedBy: string | null = null;
    let created: string;
    let changed: string;

    if (spec.confirmYn === 'y') {
      const candidateDay = baseDay.add(spec.effectOffset - 10, 'day');
      const confirmDay = candidateDay.isAfter(baseDay, 'day')
        ? baseDay.subtract(1, 'day')
        : candidateDay;
      confirmedAt = `${confirmDay.format('YYYY-MM-DD')} 10:00:00`;
      confirmedBy = 'admin';
      created = `${confirmDay.subtract(3, 'day').format('YYYY-MM-DD')} 10:00:00`;
      changed = confirmedAt;
    } else if (spec.customTimes) {
      const { createdOffset, changedOffset, time } = spec.customTimes;
      created = `${baseDay.add(createdOffset, 'day').format('YYYY-MM-DD')} ${time}`;
      changed = `${baseDay.add(changedOffset, 'day').format('YYYY-MM-DD')} ${time}`;
    } else {
      created = `${baseDay.subtract(3, 'day').format('YYYY-MM-DD')} 09:00:00`;
      changed = created;
    }

    const baseTmvid = spec.baseIdx !== null ? rows[spec.baseIdx].TMVID : null;

    rows.push({
      TMVID: tmvid,
      TERMS_TYPE: spec.termsType,
      VERSION_NO: spec.versionNo,
      EFFECT_DAY: effectDay,
      CONFIRMYN: spec.confirmYn,
      CONFIRMED_AT: confirmedAt,
      CONFIRMED_BY: confirmedBy,
      BASE_TMVID: baseTmvid,
      CHANGE_SUMMARY: spec.summary,
      TITLE_KR: titleKr,
      TITLE_EN: hasForeign('EN') ? `[${FOREIGN_TABS.EN}] ${titleKr}` : null,
      TITLE_JP: hasForeign('JP') ? `[${FOREIGN_TABS.JP}] ${titleKr}` : null,
      TITLE_CN: hasForeign('CN') ? `[${FOREIGN_TABS.CN}] ${titleKr}` : null,
      TITLE_ZH: hasForeign('ZH') ? `[${FOREIGN_TABS.ZH}] ${titleKr}` : null,
      CONTENT_KR: contentKr,
      CONTENT_EN: hasForeign('EN') ? buildForeignHtml(spec.articles, FOREIGN_TABS.EN) : null,
      CONTENT_JP: hasForeign('JP') ? buildForeignHtml(spec.articles, FOREIGN_TABS.JP) : null,
      CONTENT_CN: hasForeign('CN') ? buildForeignHtml(spec.articles, FOREIGN_TABS.CN) : null,
      CONTENT_ZH: hasForeign('ZH') ? buildForeignHtml(spec.articles, FOREIGN_TABS.ZH) : null,
      USEYN: spec.useYn,
      OWNER: 'admin',
      CREATED: created,
      MODIFIER: 'admin',
      CHANGED: changed,
    });
  }

  return rows;
}
