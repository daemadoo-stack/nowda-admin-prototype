import type dayjs from 'dayjs';
import type {
  NwdBoard,
  NwdBoardAttach,
  NwdBoardCategory,
  NwdBoardPost,
  YN,
} from '../types';
import type { SeedSeq } from './random';

/** prototype/public/dummy/attach-guide.pdf 실제 바이트 크기 */
const ATTACH_GUIDE_PDF_PATH = '/dummy/attach-guide.pdf';
const ATTACH_GUIDE_PDF_SIZE = 598;

type ForeignSpec = 'none' | 'en' | 'all4';

type PostSeedSpec = {
  categoryKey: 'notice' | 'event' | 'maintenance';
  pin: YN;
  titleKr: string;
  bodyLines: [string, string];
  startOffsetDays: number;
  startTime: string;
  endOffsetDays?: number;
  endTime?: string;
  useYn: YN;
  foreign: ForeignSpec;
  thumbnail: string | null;
  attaches?: string[];
  owner: 'admin' | 'operator';
};

function buildHtml(lines: [string, string], prefix?: string): string {
  const tag = prefix ? `${prefix} ` : '';
  return `<p>${tag}${lines[0]}</p><p>${tag}${lines[1]}</p>`;
}

function formatOffsetDateTime(
  base: dayjs.Dayjs,
  offsetDays: number,
  hhmm: string
): string {
  return `${base.add(offsetDays, 'day').format('YYYY-MM-DD')} ${hhmm}:00`;
}

/**
 * 게시판 시드 생성 (기획서 7.6절·T17):
 * - NWD_BOARD 1건(notice '공지사항')
 * - NWD_BOARD_CATEGORY 3건(공지·이벤트·점검)
 * - NWD_BOARD_POST 12건(게시 중 7(고정 2), 게시 예정 2, 게시 종료 2, 미게시 1)
 * - NWD_BOARD_ATTACH 4건(모두 /dummy/attach-guide.pdf)
 */
export function buildBoardsSeed(
  d0: dayjs.Dayjs,
  seq: SeedSeq
): {
  NWD_BOARD: NwdBoard[];
  NWD_BOARD_CATEGORY: NwdBoardCategory[];
  NWD_BOARD_POST: NwdBoardPost[];
  NWD_BOARD_ATTACH: NwdBoardAttach[];
} {
  const base = d0.startOf('day');
  const boardCreated = `${base.subtract(200, 'day').format('YYYY-MM-DD')} 09:00:00`;

  const NWD_BOARD: NwdBoard[] = [
    {
      BOARD_ID: 'notice',
      BOARD_NAME: '공지사항',
      DESCRIPTION: '앱 공지사항 게시판',
      SORT_ORDER: 1,
      USE_MULTILANG_YN: 'y',
      USE_CATEGORY_YN: 'y',
      USE_PERIOD_YN: 'y',
      USE_ATTACH_YN: 'y',
      ATTACH_MAX_CNT: 5,
      USEYN: 'y',
      OWNER: 'admin',
      CREATED: boardCreated,
      MODIFIER: 'admin',
      CHANGED: boardCreated,
    },
  ];

  const categorySpecs: Array<{
    key: 'notice' | 'event' | 'maintenance';
    nameKr: string;
    sortOrder: number;
  }> = [
    { key: 'notice', nameKr: '공지', sortOrder: 1 },
    { key: 'event', nameKr: '이벤트', sortOrder: 2 },
    { key: 'maintenance', nameKr: '점검', sortOrder: 3 },
  ];

  const categoryIdByKey: Record<'notice' | 'event' | 'maintenance', string> = {
    notice: '',
    event: '',
    maintenance: '',
  };

  const NWD_BOARD_CATEGORY: NwdBoardCategory[] = categorySpecs.map((spec) => {
    const id = seq.next('BCT', 6);
    categoryIdByKey[spec.key] = id;
    return {
      CATEGORY_ID: id,
      BOARD_ID: 'notice',
      CATEGORY_NAME_KR: spec.nameKr,
      CATEGORY_NAME_EN: `[EN] ${spec.nameKr}`,
      CATEGORY_NAME_JP: `[JP] ${spec.nameKr}`,
      CATEGORY_NAME_CN: `[ZH_CN] ${spec.nameKr}`,
      CATEGORY_NAME_ZH: `[ZH_TW] ${spec.nameKr}`,
      SORT_ORDER: spec.sortOrder,
      USEYN: 'y',
      OWNER: 'admin',
      CREATED: boardCreated,
      MODIFIER: 'admin',
      CHANGED: boardCreated,
    };
  });

  const postSpecs: PostSeedSpec[] = [
    {
      categoryKey: 'notice',
      pin: 'y',
      titleKr: '나우다 디지털 관광증 이용 안내',
      bodyLines: [
        '나우다 앱에서 디지털 관광증을 발급받는 방법을 안내합니다.',
        '자세한 내용은 앱 공지 화면을 확인하세요.',
      ],
      startOffsetDays: -150,
      startTime: '09:00',
      useYn: 'y',
      foreign: 'all4',
      thumbnail: '/dummy/notice-1.svg',
      attaches: ['나우다_이용안내(견본).pdf', '포인트_적립_기준(견본).pdf'],
      owner: 'admin',
    },
    {
      categoryKey: 'notice',
      pin: 'y',
      titleKr: '개인정보 처리방침 개정 안내',
      bodyLines: [
        '서비스 운영 기준 변경에 따라 개인정보 처리방침 일부 조항을 개정합니다.',
        '개정된 전문과 변경 대비표는 첨부 파일과 약관 화면에서 확인할 수 있습니다.',
      ],
      startOffsetDays: -35,
      startTime: '10:00',
      useYn: 'y',
      foreign: 'en',
      thumbnail: null,
      attaches: ['개인정보_처리방침_개정_대비표(견본).pdf'],
      owner: 'admin',
    },
    {
      categoryKey: 'event',
      pin: 'n',
      titleKr: '겨울 스탬프 투어 이벤트 안내',
      bodyLines: [
        '겨울 시즌 제휴처 방문 인증을 완료하면 기념 배지와 추가 포인트를 드립니다.',
        '이벤트 기간과 참여 제휴처 목록은 앱 이벤트 메뉴에서 확인하세요.',
      ],
      startOffsetDays: -10,
      startTime: '09:00',
      endOffsetDays: 50,
      endTime: '23:59',
      useYn: 'y',
      foreign: 'all4',
      thumbnail: '/dummy/notice-2.svg',
      owner: 'operator',
    },
    {
      categoryKey: 'maintenance',
      pin: 'n',
      titleKr: '서버 점검 안내(완료)',
      bodyLines: [
        '안정적인 서비스 제공을 위한 정기 서버 점검이 정상적으로 완료되었습니다.',
        '점검 시간 동안 기다려 주신 이용자 여러분께 감사드립니다.',
      ],
      startOffsetDays: -40,
      startTime: '09:00',
      endOffsetDays: -38,
      endTime: '18:00',
      useYn: 'y',
      foreign: 'none',
      thumbnail: null,
      owner: 'admin',
    },
    {
      categoryKey: 'notice',
      pin: 'n',
      titleKr: '신규 제휴처 추가 안내',
      bodyLines: [
        '제주 전역의 관광지와 카페, 체험 공간이 나우다 신규 제휴처로 합류했습니다.',
        '방문 전 제휴처 상세 화면에서 혜택과 위치 인증 안내를 확인해 보세요.',
      ],
      startOffsetDays: -20,
      startTime: '14:00',
      useYn: 'y',
      foreign: 'all4',
      thumbnail: '/dummy/notice-1.svg',
      attaches: ['신규_제휴처_목록(견본).pdf'],
      owner: 'operator',
    },
    {
      categoryKey: 'event',
      pin: 'n',
      titleKr: '가을 오름 미션 결과 발표',
      bodyLines: [
        '가을 오름 미션에 참여해 주신 모든 나우다 회원 여러분께 감사드립니다.',
        '목표를 달성한 회원에게는 앱 내 배지와 보상 포인트가 지급되었습니다.',
      ],
      startOffsetDays: -60,
      startTime: '10:00',
      endOffsetDays: -30,
      endTime: '23:59',
      useYn: 'y',
      foreign: 'en',
      thumbnail: null,
      owner: 'admin',
    },
    {
      categoryKey: 'notice',
      pin: 'n',
      titleKr: '포인트 적립 기준 변경 사전 안내',
      bodyLines: [
        '보다 공정한 리워드 운영을 위해 제휴처 QR 인증 포인트 적립 기준을 일부 정비합니다.',
        '변경 적용일과 세부 기준은 시행 전 앱 공지 화면에서 다시 안내해 드립니다.',
      ],
      startOffsetDays: 3,
      startTime: '09:00',
      useYn: 'y',
      foreign: 'none',
      thumbnail: null,
      owner: 'admin',
    },
    {
      categoryKey: 'maintenance',
      pin: 'n',
      titleKr: '정기 점검 예정 안내',
      bodyLines: [
        '시스템 성능 개선을 위해 예정된 기간 동안 일부 인증 기능이 잠시 제한될 수 있습니다.',
        '점검이 끝나는 즉시 정상 서비스로 전환될 예정입니다.',
      ],
      startOffsetDays: 10,
      startTime: '09:00',
      endOffsetDays: 12,
      endTime: '18:00',
      useYn: 'y',
      foreign: 'none',
      thumbnail: null,
      owner: 'admin',
    },
    {
      categoryKey: 'notice',
      pin: 'n',
      titleKr: '앱 업데이트 안내',
      bodyLines: [
        'QR 스캔 속도와 쿠폰함 화면 사용성을 개선한 최신 버전이 배포되었습니다.',
        '원활한 이용을 위해 앱 스토어에서 최신 버전으로 업데이트해 주세요.',
      ],
      startOffsetDays: -5,
      startTime: '09:00',
      useYn: 'y',
      foreign: 'none',
      thumbnail: null,
      owner: 'admin',
    },
    {
      categoryKey: 'event',
      pin: 'n',
      titleKr: '나우다 SNS 인증 이벤트',
      bodyLines: [
        '디지털 관광증 사용 후기를 지정 해시태그와 함께 공유하면 추첨 혜택을 드립니다.',
        '참여 방법과 당첨자 안내 일정은 이벤트 상세 페이지에서 확인하세요.',
      ],
      startOffsetDays: -3,
      startTime: '09:00',
      endOffsetDays: 27,
      endTime: '23:59',
      useYn: 'y',
      foreign: 'all4',
      thumbnail: '/dummy/notice-2.svg',
      owner: 'operator',
    },
    {
      categoryKey: 'notice',
      pin: 'n',
      titleKr: '고객센터 운영 시간 안내',
      bodyLines: [
        '나우다 디지털 관광증 이용 문의는 평일 오전 9시부터 오후 6시까지 상담할 수 있습니다.',
        '주말 및 공휴일에 접수된 문의는 다음 영업일에 순차적으로 답변해 드립니다.',
      ],
      startOffsetDays: -90,
      startTime: '09:00',
      useYn: 'y',
      foreign: 'none',
      thumbnail: null,
      owner: 'admin',
    },
    {
      categoryKey: 'notice',
      pin: 'n',
      titleKr: '시험 공지(미게시)',
      bodyLines: [
        '관리자 화면에서 미게시 상태 표시를 확인하기 위한 시험용 공지글입니다.',
        '사용여부가 N이므로 앱 공지 목록에는 노출되지 않습니다.',
      ],
      startOffsetDays: -1,
      startTime: '09:00',
      useYn: 'n',
      foreign: 'none',
      thumbnail: null,
      owner: 'admin',
    },
  ];

  const NWD_BOARD_POST: NwdBoardPost[] = [];
  const NWD_BOARD_ATTACH: NwdBoardAttach[] = [];

  for (const spec of postSpecs) {
    const postId = seq.next('PST', 6);
    const postStdt = formatOffsetDateTime(base, spec.startOffsetDays, spec.startTime);
    const postFndt =
      spec.endOffsetDays !== undefined && spec.endTime
        ? formatOffsetDateTime(base, spec.endOffsetDays, spec.endTime)
        : null;
    // CREATED = 게시 시작 - 1일 (게시 시작이 D0 이후면 D0-2일 10:00:00)
    const created =
      spec.startOffsetDays > 0
        ? `${base.subtract(2, 'day').format('YYYY-MM-DD')} 10:00:00`
        : formatOffsetDateTime(base, spec.startOffsetDays - 1, spec.startTime);

    const hasEn = spec.foreign === 'en' || spec.foreign === 'all4';
    const hasOthers = spec.foreign === 'all4';

    // SYS-07 미리보기 가독성을 위해 주요 키(TITLE_KR·USEYN_EN·POST_STDT 등)를 앞쪽에 배치
    NWD_BOARD_POST.push({
      POSTID: postId,
      BOARD_ID: 'notice',
      CATEGORY_ID: categoryIdByKey[spec.categoryKey],
      PIN_YN: spec.pin,
      TITLE_KR: spec.titleKr,
      USEYN: spec.useYn,
      USEYN_KR: 'y',
      USEYN_EN: hasEn ? 'y' : 'n',
      USEYN_JP: hasOthers ? 'y' : 'n',
      USEYN_CN: hasOthers ? 'y' : 'n',
      USEYN_ZH: hasOthers ? 'y' : 'n',
      POST_STDT: postStdt,
      POST_FNDT: postFndt,
      THUMBNAIL: spec.thumbnail,
      TITLE_EN: hasEn ? `[EN] ${spec.titleKr}` : null,
      TITLE_JP: hasOthers ? `[JP] ${spec.titleKr}` : null,
      TITLE_CN: hasOthers ? `[ZH_CN] ${spec.titleKr}` : null,
      TITLE_ZH: hasOthers ? `[ZH_TW] ${spec.titleKr}` : null,
      CONTENT_KR: buildHtml(spec.bodyLines),
      CONTENT_EN: hasEn ? buildHtml(spec.bodyLines, '[EN]') : null,
      CONTENT_JP: hasOthers ? buildHtml(spec.bodyLines, '[JP]') : null,
      CONTENT_CN: hasOthers ? buildHtml(spec.bodyLines, '[ZH_CN]') : null,
      CONTENT_ZH: hasOthers ? buildHtml(spec.bodyLines, '[ZH_TW]') : null,
      OWNER: spec.owner,
      CREATED: created,
      MODIFIER: spec.owner,
      CHANGED: created,
    });

    if (spec.attaches && spec.attaches.length > 0) {
      spec.attaches.forEach((fileName, idx) => {
        NWD_BOARD_ATTACH.push({
          ATTACHID: seq.next('BAT', 8),
          POSTID: postId,
          FILE_PATH: ATTACH_GUIDE_PDF_PATH,
          FILE_NAME: fileName,
          FILE_SIZE: ATTACH_GUIDE_PDF_SIZE,
          SORT_ORDER: idx + 1,
          USEYN: 'y',
          OWNER: spec.owner,
          CREATED: created,
          MODIFIER: spec.owner,
          CHANGED: created,
        });
      });
    }
  }

  return {
    NWD_BOARD,
    NWD_BOARD_CATEGORY,
    NWD_BOARD_POST,
    NWD_BOARD_ATTACH,
  };
}
