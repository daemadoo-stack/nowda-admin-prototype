import dayjs from 'dayjs';
import type {
  Audit,
  NwdAdmin,
  NwdCode,
  NwdCodeGroup,
  NwdRole,
  NwdRoleMenu,
  YN,
} from '../types';

const ALL_MENU_IDS = [
  'banner',
  'theme',
  'event',
  'member',
  'verification',
  'aprvReq',
  'partner',
  'coupon',
  'badge',
  'badgeAcquire',
  'admin',
  'role',
  'code',
  'privacyLog',
  'dummyData',
  'showcase',
] as const;

type PermCode = '' | 'R' | 'RU' | 'RD' | 'RUD';

const ROLE_MENU_MATRIX: Record<'OPERATOR' | 'CONTENT' | 'VIEWER', Record<string, PermCode>> = {
  OPERATOR: {
    banner: 'RU',
    theme: 'RU',
    event: 'RU',
    member: 'RD',
    verification: 'RD',
    aprvReq: 'RU',
    partner: 'RU',
    coupon: 'RUD',
    badge: 'RU',
    badgeAcquire: 'RUD',
    admin: '',
    role: '',
    code: '',
    privacyLog: '',
    dummyData: '',
    showcase: '',
  },
  CONTENT: {
    banner: 'RU',
    theme: 'RU',
    event: 'RU',
    member: '',
    verification: '',
    aprvReq: '',
    partner: 'RU',
    coupon: '',
    badge: 'RU',
    badgeAcquire: '',
    admin: '',
    role: '',
    code: '',
    privacyLog: '',
    dummyData: '',
    showcase: '',
  },
  VIEWER: {
    banner: 'R',
    theme: 'R',
    event: 'R',
    member: '',
    verification: '',
    aprvReq: '',
    partner: 'R',
    coupon: '',
    badge: 'R',
    badgeAcquire: '',
    admin: '',
    role: '',
    code: '',
    privacyLog: '',
    dummyData: '',
    showcase: '',
  },
};

export function buildSystemSeed(seededAt: string): {
  NWD_ADMIN: NwdAdmin[];
  NWD_ROLE: NwdRole[];
  NWD_ROLE_MENU: NwdRoleMenu[];
  NWD_CODE_GROUP: NwdCodeGroup[];
  NWD_CODE: NwdCode[];
} {
  const audit: Audit = {
    OWNER: 'admin',
    CREATED: seededAt,
    MODIFIER: 'admin',
    CHANGED: seededAt,
  };

  const baseDate = dayjs(seededAt);

  // 기획서 3.5절 더미 관리자 계정 6건
  const NWD_ADMIN: NwdAdmin[] = [
    {
      ...audit,
      ADMIN_ID: 'admin',
      ADMIN_NAME: '시스템관리자',
      PASSWORD: 'nowda1234!',
      EMAIL: 'admin@example.go.kr',
      ROLE_ID: 'SUPER',
      USEYN: 'y',
      LAST_LOGIN_AT: `${baseDate.subtract(1, 'day').format('YYYY-MM-DD')} 18:40:00`,
    },
    {
      ...audit,
      ADMIN_ID: 'operator',
      ADMIN_NAME: '운영담당자',
      PASSWORD: 'nowda1234!',
      EMAIL: 'operator@example.go.kr',
      ROLE_ID: 'OPERATOR',
      USEYN: 'y',
      LAST_LOGIN_AT: `${baseDate.subtract(2, 'day').format('YYYY-MM-DD')} 14:20:00`,
    },
    {
      ...audit,
      ADMIN_ID: 'content',
      ADMIN_NAME: '콘텐츠담당자',
      PASSWORD: 'nowda1234!',
      EMAIL: 'content@example.go.kr',
      ROLE_ID: 'CONTENT',
      USEYN: 'y',
      LAST_LOGIN_AT: `${baseDate.subtract(3, 'day').format('YYYY-MM-DD')} 09:15:00`,
    },
    {
      ...audit,
      ADMIN_ID: 'viewer',
      ADMIN_NAME: '조회담당자',
      PASSWORD: 'nowda1234!',
      EMAIL: 'viewer@example.go.kr',
      ROLE_ID: 'VIEWER',
      USEYN: 'y',
      LAST_LOGIN_AT: null,
    },
    {
      ...audit,
      ADMIN_ID: 'retired',
      ADMIN_NAME: '이전담당자',
      PASSWORD: 'nowda1234!',
      EMAIL: 'retired@example.go.kr',
      ROLE_ID: 'OPERATOR',
      USEYN: 'n',
      LAST_LOGIN_AT: `${baseDate.subtract(30, 'day').format('YYYY-MM-DD')} 17:00:00`,
    },
    {
      ...audit,
      ADMIN_ID: 'noemail',
      ADMIN_NAME: '메일미등록',
      PASSWORD: 'nowda1234!',
      EMAIL: null,
      ROLE_ID: 'CONTENT',
      USEYN: 'y',
      LAST_LOGIN_AT: null,
    },
  ];

  // 기획서 7.6절 시드 권한 4종
  const NWD_ROLE: NwdRole[] = [
    {
      ...audit,
      ROLE_ID: 'SUPER',
      ROLE_NAME: '최고관리자',
      DESCRIPTION: '모든 화면·기능. 수정·삭제할 수 없습니다',
      SYSTEM_YN: 'y',
      USEYN: 'y',
    },
    {
      ...audit,
      ROLE_ID: 'OPERATOR',
      ROLE_NAME: '운영자',
      DESCRIPTION: '나우다 관리 전체',
      SYSTEM_YN: 'n',
      USEYN: 'y',
    },
    {
      ...audit,
      ROLE_ID: 'CONTENT',
      ROLE_NAME: '콘텐츠 관리자',
      DESCRIPTION: '메인페이지·이벤트·제휴처 정보·배지 정책',
      SYSTEM_YN: 'n',
      USEYN: 'y',
    },
    {
      ...audit,
      ROLE_ID: 'VIEWER',
      ROLE_NAME: '조회 전용',
      DESCRIPTION: '개인정보 아닌 화면 조회',
      SYSTEM_YN: 'n',
      USEYN: 'y',
    },
  ];

  // 기획서 7.6절 시드 권한별 화면 권한 (OPERATOR·CONTENT·VIEWER × 16개 메뉴 = 48건)
  const NWD_ROLE_MENU: NwdRoleMenu[] = [];
  for (const roleId of ['OPERATOR', 'CONTENT', 'VIEWER'] as const) {
    const perms = ROLE_MENU_MATRIX[roleId];
    for (const menuId of ALL_MENU_IDS) {
      const code = perms[menuId] ?? '';
      const readYn: YN = code.includes('R') ? 'y' : 'n';
      const updateYn: YN = code.includes('U') ? 'y' : 'n';
      const downloadYn: YN = code.includes('D') ? 'y' : 'n';
      NWD_ROLE_MENU.push({
        ...audit,
        ROLE_ID: roleId,
        MENU_ID: menuId,
        READ_YN: readYn,
        UPDATE_YN: updateYn,
        DOWNLOAD_YN: downloadYn,
      });
    }
  }

  // 기획서 7.5절 공통코드 그룹 6건
  const NWD_CODE_GROUP: NwdCodeGroup[] = [
    {
      ...audit,
      GROUP_ID: 'langcd',
      GROUP_NAME: '언어',
      DESCRIPTION: '운영 언어 코드(5개 고정)',
      SYSTEM_YN: 'y',
      USEYN: 'y',
    },
    {
      ...audit,
      GROUP_ID: 'nowdaSpotCategory',
      GROUP_NAME: '나우다 스팟 분류',
      DESCRIPTION: '제휴처 스팟 분류(화면 표기 태그)',
      SYSTEM_YN: 'n',
      USEYN: 'y',
    },
    {
      ...audit,
      GROUP_ID: 'aprvSts',
      GROUP_NAME: '승인적립 요청상태',
      DESCRIPTION: '고향사랑 기부 포인트 신청 상태',
      SYSTEM_YN: 'y',
      USEYN: 'y',
    },
    {
      ...audit,
      GROUP_ID: 'aprvReqType',
      GROUP_NAME: '승인적립요청타입',
      DESCRIPTION: '승인적립 요청 유형',
      SYSTEM_YN: 'n',
      USEYN: 'y',
    },
    {
      ...audit,
      GROUP_ID: 'aprvReqFromType',
      GROUP_NAME: '승인적립요청 신청구분',
      DESCRIPTION: '승인적립 신청 구분',
      SYSTEM_YN: 'n',
      USEYN: 'y',
    },
    {
      ...audit,
      GROUP_ID: 'hasRouteParam',
      GROUP_NAME: '유입경로',
      DESCRIPTION: '회원 가입 유입경로',
      SYSTEM_YN: 'n',
      USEYN: 'y',
    },
  ];

  // 기획서 7.5절 공통코드 20건 (말레이시아어 제외)
  const rawCodes: Array<[string, string, string, number]> = [
    // langcd (5)
    ['langcd', 'kr', '한국어', 1],
    ['langcd', 'en', '영어', 2],
    ['langcd', 'jp', '일어', 3],
    ['langcd', 'cn', '중국어_간체', 4],
    ['langcd', 'zh', '중국어_번체', 5],
    // nowdaSpotCategory (5)
    ['nowdaSpotCategory', 'tour', '관광지', 1],
    ['nowdaSpotCategory', 'activity', '체험·레포츠', 2],
    ['nowdaSpotCategory', 'food', '식음료', 3],
    ['nowdaSpotCategory', 'shopping', '쇼핑·소품샵', 4],
    ['nowdaSpotCategory', 'etc', '기타', 5],
    // aprvSts (4)
    ['aprvSts', 'PEND', '대기', 1],
    ['aprvSts', 'APRV', '승인', 2],
    ['aprvSts', 'RJCT', '거절', 3],
    ['aprvSts', 'CNCL', '취소', 4],
    // aprvReqType (1)
    ['aprvReqType', 'SAVE', '승인적립', 1],
    // aprvReqFromType (1)
    ['aprvReqFromType', 'HOMETOWN', '고향사랑 기부', 1],
    // hasRouteParam (4)
    ['hasRouteParam', 'airport_ad', '공항 광고', 1],
    ['hasRouteParam', 'booth', '부스', 2],
    ['hasRouteParam', 'instagram', '인스타그램', 3],
    ['hasRouteParam', 'naver_blog', '네이버 블로그', 4],
  ];

  const NWD_CODE: NwdCode[] = rawCodes.map(([GROUP_ID, CODE, CODE_NAME, SORT_ORDER]) => ({
    ...audit,
    GROUP_ID,
    CODE,
    CODE_NAME,
    SORT_ORDER,
    USEYN: 'y',
  }));

  return {
    NWD_ADMIN,
    NWD_ROLE,
    NWD_ROLE_MENU,
    NWD_CODE_GROUP,
    NWD_CODE,
  };
}
