import dayjs from 'dayjs';
import { FIXED_MENU_IDS } from '../../app/menuIds';
import type {
  Audit,
  NwdAdmin,
  NwdCode,
  NwdCodeGroup,
  NwdPrivacyLog,
  NwdRole,
  NwdRoleMenu,
  PrivacyReason,
  YN,
} from '../types';
import type { SeedSeq } from './random';

type PermCode = '' | 'R' | 'RU' | 'RD' | 'RUD';

const ROLE_MENU_MATRIX: Record<'OPERATOR' | 'CONTENT' | 'VIEWER', Record<string, PermCode>> = {
  OPERATOR: {
    banner: 'RU',
    theme: 'RU',
    event: 'RU',
    member: 'RD',
    verification: 'RD',
    aprvReq: 'RU',
    pointHistory: 'RUD',
    partner: 'RU',
    coupon: 'RUD',
    badge: 'RU',
    badgeAcquire: 'RUD',
    terms: 'RU',
    page: 'RU',
    statistics: 'RD',
    statSetting: 'RU',
    brd_notice: 'RU',
    admin: '',
    role: '',
    code: '',
    boardAdmin: '',
    privacyLog: '',
    privacyDeletion: '',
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
    pointHistory: '',
    partner: 'RU',
    coupon: '',
    badge: 'RU',
    badgeAcquire: '',
    terms: 'R',
    page: 'RU',
    statistics: 'R',
    statSetting: '',
    brd_notice: 'RU',
    admin: '',
    role: '',
    code: '',
    boardAdmin: '',
    privacyLog: '',
    privacyDeletion: '',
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
    pointHistory: '',
    partner: 'R',
    coupon: '',
    badge: 'R',
    badgeAcquire: '',
    terms: 'R',
    page: 'R',
    statistics: 'R',
    statSetting: '',
    brd_notice: 'R',
    admin: '',
    role: '',
    code: '',
    boardAdmin: '',
    privacyLog: '',
    privacyDeletion: '',
    dummyData: '',
    showcase: '',
  },
};

export function buildSystemSeed(
  seededAt: string,
  boardMenuIds: readonly string[] = ['brd_notice']
): {
  NWD_ADMIN: NwdAdmin[];
  NWD_ROLE: NwdRole[];
  NWD_ROLE_MENU: NwdRoleMenu[];
  NWD_CODE_GROUP: NwdCodeGroup[];
  NWD_CODE: NwdCode[];
} {
  const baseDate = dayjs(seededAt).startOf('day');
  const systemCreated = `${baseDate.subtract(180, 'day').format('YYYY-MM-DD')} 09:00:00`;

  const audit: Audit = {
    OWNER: 'admin',
    CREATED: systemCreated,
    MODIFIER: 'admin',
    CHANGED: systemCreated,
  };

  // 기획서 3.5절 더미 관리자 계정 6건 (미리보기 가독성을 위해 주요 키를 앞쪽에 배치)
  const NWD_ADMIN: NwdAdmin[] = [
    {
      ADMIN_ID: 'admin',
      ADMIN_NAME: '시스템관리자',
      EMAIL: 'admin@example.go.kr',
      PASSWORD: 'nowda1234!',
      ROLE_ID: 'SUPER',
      USEYN: 'y',
      LAST_LOGIN_AT: `${baseDate.subtract(1, 'day').format('YYYY-MM-DD')} 18:40:00`,
      ...audit,
    },
    {
      ADMIN_ID: 'operator',
      ADMIN_NAME: '운영담당자',
      EMAIL: 'operator@example.go.kr',
      PASSWORD: 'nowda1234!',
      ROLE_ID: 'OPERATOR',
      USEYN: 'y',
      LAST_LOGIN_AT: `${baseDate.subtract(2, 'day').format('YYYY-MM-DD')} 14:20:00`,
      ...audit,
    },
    {
      ADMIN_ID: 'content',
      ADMIN_NAME: '콘텐츠담당자',
      EMAIL: 'content@example.go.kr',
      PASSWORD: 'nowda1234!',
      ROLE_ID: 'CONTENT',
      USEYN: 'y',
      LAST_LOGIN_AT: `${baseDate.subtract(3, 'day').format('YYYY-MM-DD')} 09:15:00`,
      ...audit,
    },
    {
      ADMIN_ID: 'viewer',
      ADMIN_NAME: '조회담당자',
      EMAIL: 'viewer@example.go.kr',
      PASSWORD: 'nowda1234!',
      ROLE_ID: 'VIEWER',
      USEYN: 'y',
      LAST_LOGIN_AT: null,
      ...audit,
    },
    {
      ADMIN_ID: 'retired',
      ADMIN_NAME: '이전담당자',
      EMAIL: 'retired@example.go.kr',
      PASSWORD: 'nowda1234!',
      ROLE_ID: 'OPERATOR',
      USEYN: 'n',
      LAST_LOGIN_AT: `${baseDate.subtract(30, 'day').format('YYYY-MM-DD')} 17:00:00`,
      ...audit,
    },
    {
      ADMIN_ID: 'noemail',
      ADMIN_NAME: '메일미등록',
      EMAIL: null,
      PASSWORD: 'nowda1234!',
      ROLE_ID: 'CONTENT',
      USEYN: 'y',
      LAST_LOGIN_AT: null,
      ...audit,
    },
  ];

  // 기획서 7.6절 시드 권한 4종
  const NWD_ROLE: NwdRole[] = [
    {
      ROLE_ID: 'SUPER',
      ROLE_NAME: '최고관리자',
      DESCRIPTION: '모든 화면·기능. 수정·삭제할 수 없습니다',
      SYSTEM_YN: 'y',
      USEYN: 'y',
      ...audit,
    },
    {
      ROLE_ID: 'OPERATOR',
      ROLE_NAME: '운영자',
      DESCRIPTION: '나우다 관리 전체',
      SYSTEM_YN: 'n',
      USEYN: 'y',
      ...audit,
    },
    {
      ROLE_ID: 'CONTENT',
      ROLE_NAME: '콘텐츠 관리자',
      DESCRIPTION: '메인페이지·이벤트·제휴처 정보·배지 정책',
      SYSTEM_YN: 'n',
      USEYN: 'y',
      ...audit,
    },
    {
      ROLE_ID: 'VIEWER',
      ROLE_NAME: '조회 전용',
      DESCRIPTION: '개인정보 아닌 화면 조회',
      SYSTEM_YN: 'n',
      USEYN: 'y',
      ...audit,
    },
  ];

  // 기획서 7.6절 시드 권한별 화면 권한 (OPERATOR·CONTENT·VIEWER × (고정 23 + 시드 게시판 1 = 24개 메뉴) = 72건)
  const seedMenuIds: string[] = [...FIXED_MENU_IDS, ...boardMenuIds];
  const NWD_ROLE_MENU: NwdRoleMenu[] = [];
  for (const roleId of ['OPERATOR', 'CONTENT', 'VIEWER'] as const) {
    const perms = ROLE_MENU_MATRIX[roleId];
    for (const menuId of seedMenuIds) {
      const code = perms[menuId] ?? '';
      const readYn: YN = code.includes('R') ? 'y' : 'n';
      const updateYn: YN = code.includes('U') ? 'y' : 'n';
      const downloadYn: YN = code.includes('D') ? 'y' : 'n';
      NWD_ROLE_MENU.push({
        ROLE_ID: roleId,
        MENU_ID: menuId,
        READ_YN: readYn,
        UPDATE_YN: updateYn,
        DOWNLOAD_YN: downloadYn,
        ...audit,
      });
    }
  }

  // 기획서 7.5절 공통코드 그룹 8건
  const NWD_CODE_GROUP: NwdCodeGroup[] = [
    {
      GROUP_ID: 'langcd',
      GROUP_NAME: '언어',
      DESCRIPTION: '운영 언어 코드(5개 고정)',
      SYSTEM_YN: 'y',
      USEYN: 'y',
      ...audit,
    },
    {
      GROUP_ID: 'nowdaSpotCategory',
      GROUP_NAME: '나우다 스팟 분류',
      DESCRIPTION: '제휴처 스팟 분류(화면 표기 태그)',
      SYSTEM_YN: 'n',
      USEYN: 'y',
      ...audit,
    },
    {
      GROUP_ID: 'aprvSts',
      GROUP_NAME: '승인적립 요청상태',
      DESCRIPTION: '고향사랑 기부 포인트 신청 상태',
      SYSTEM_YN: 'y',
      USEYN: 'y',
      ...audit,
    },
    {
      GROUP_ID: 'aprvReqType',
      GROUP_NAME: '승인적립요청타입',
      DESCRIPTION: '승인적립 요청 유형',
      SYSTEM_YN: 'n',
      USEYN: 'y',
      ...audit,
    },
    {
      GROUP_ID: 'aprvReqFromType',
      GROUP_NAME: '승인적립요청 신청구분',
      DESCRIPTION: '승인적립 신청 구분',
      SYSTEM_YN: 'n',
      USEYN: 'y',
      ...audit,
    },
    {
      GROUP_ID: 'hasRouteParam',
      GROUP_NAME: '유입경로',
      DESCRIPTION: '회원 가입 유입경로',
      SYSTEM_YN: 'n',
      USEYN: 'y',
      ...audit,
    },
    {
      GROUP_ID: 'termsType',
      GROUP_NAME: '약관 종류',
      DESCRIPTION: '나우다 약관 종류(약관 관리 화면의 종류 목록)',
      SYSTEM_YN: 'n',
      USEYN: 'y',
      ...audit,
    },
    {
      GROUP_ID: 'pointType',
      GROUP_NAME: '포인트 종류',
      DESCRIPTION: '포인트 부여내역의 포인트 종류(화면 규칙과 연결된 시스템 코드)',
      SYSTEM_YN: 'y',
      USEYN: 'y',
      ...audit,
    },
  ];

  // 기획서 7.5절 공통코드 29건 (말레이시아어 제외)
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
    // termsType (4)
    ['termsType', 'service', '이용약관', 1],
    ['termsType', 'privacy', '개인정보 처리방침', 2],
    ['termsType', 'location', '위치정보 이용약관', 3],
    ['termsType', 'marketing', '마케팅 정보 수신 동의', 4],
    // pointType (5)
    ['pointType', 'VISIT', '방문인증', 1],
    ['pointType', 'TAMNA', '탐나는전', 2],
    ['pointType', 'BADGE', '배지획득', 3],
    ['pointType', 'HOMETOWN', '고향사랑기부제', 4],
    ['pointType', 'PLEDGE', '가입 서약', 5],
  ];

  const NWD_CODE: NwdCode[] = rawCodes.map(([GROUP_ID, CODE, CODE_NAME, SORT_ORDER]) => ({
    GROUP_ID,
    CODE,
    CODE_NAME,
    SORT_ORDER,
    USEYN: 'y',
    ...audit,
  }));

  return {
    NWD_ADMIN,
    NWD_ROLE,
    NWD_ROLE_MENU,
    NWD_CODE_GROUP,
    NWD_CODE,
  };
}

/**
 * 기획서 7.6절 NWD_PRIVACY_LOG 6건:
 * admin·operator가 최근 30일 동안 MEM-01·MEM-02·PTN-05·BDG-03에서 내려받은 이력.
 * 사유 4종 섞음, 기타 1건은 상세 사유.
 */
export function buildPrivacyLogSeed(d0: dayjs.Dayjs, seq: SeedSeq): NwdPrivacyLog[] {
  const base = d0.startOf('day');
  const specs: Array<{
    adminId: string;
    screenId: string;
    reason: PrivacyReason;
    detail: string | null;
    rowCount: number;
    conditions: string;
    daysAgo: number;
    time: string;
  }> = [
    {
      adminId: 'admin',
      screenId: 'MEM-01',
      reason: '운영 통계 작성',
      detail: null,
      rowCount: 300,
      conditions: '',
      daysAgo: 26,
      time: '10:15:22',
    },
    {
      adminId: 'operator',
      screenId: 'MEM-02',
      reason: '민원 처리',
      detail: null,
      rowCount: 48,
      conditions: '제휴처명=애월',
      daysAgo: 21,
      time: '14:32:08',
    },
    {
      adminId: 'operator',
      screenId: 'BDG-03',
      reason: '상품 발송',
      detail: null,
      rowCount: 19,
      conditions: '획득 배지명=제주 탐험가; 사용여부=Y',
      daysAgo: 15,
      time: '11:04:41',
    },
    {
      adminId: 'admin',
      screenId: 'PTN-05',
      reason: '운영 통계 작성',
      detail: null,
      rowCount: 30,
      conditions: '코드 상태=사용 완료',
      daysAgo: 10,
      time: '16:48:19',
    },
    {
      adminId: 'operator',
      screenId: 'MEM-01',
      reason: '기타',
      detail: '제주관광공사 내부 감사 자료 제출용',
      rowCount: 30,
      conditions: '회원 구분=외국인',
      daysAgo: 5,
      time: '09:27:55',
    },
    {
      adminId: 'admin',
      screenId: 'BDG-03',
      reason: '상품 발송',
      detail: null,
      rowCount: 24,
      conditions: '획득 배지명=감귤 챌린지; 사용여부=Y',
      daysAgo: 1,
      time: '15:12:30',
    },
  ];

  return specs.map((s) => ({
    LOGID: seq.next('PLG', 8),
    ADMIN_ID: s.adminId,
    SCREEN_ID: s.screenId,
    REASON: s.reason,
    REASON_DETAIL: s.detail,
    ROW_COUNT: s.rowCount,
    CONDITIONS: s.conditions,
    CREATED: `${base.subtract(s.daysAgo, 'day').format('YYYY-MM-DD')} ${s.time}`,
  }));
}
