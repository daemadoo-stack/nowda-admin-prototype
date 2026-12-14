import type { DbTables, TableName } from './types';

export type AuditMode = 'full' | 'time' | 'none';

export type TableMetaItem = {
  label: string;
  pk: string[];
  audit: AuditMode;
  hardDelete?: boolean;
};

/**
 * 전체 테이블 메타 정보 (순서: 메뉴 레지스트리 순서 + 메뉴 없는 테이블 끝 — Q-SYS-15)
 * 물리 삭제(hardDelete: true)는 VJ_DGT_BANNER, VJ_DGT_THEME_TRAVEL 두 테이블만 허용(D-06).
 */
export const TABLE_META: Record<TableName, TableMetaItem> = {
  VJ_DGT_BANNER: {
    label: '메인 배너 관리',
    pk: ['BANNERID'],
    audit: 'full',
    hardDelete: true,
  },
  VJ_DGT_THEME_TRAVEL: {
    label: '테마여행 관리',
    pk: ['THEMEID'],
    audit: 'full',
    hardDelete: true,
  },
  VJ_DGT_EVENT: {
    label: '나우다 이벤트 관리',
    pk: ['EVENTID'],
    audit: 'full',
  },
  VJ_DGT_RGD_ID: {
    label: '발급 회원 관리',
    pk: ['ID'],
    audit: 'time',
  },
  VJ_DGT_RGD_ID_VERIFICATE: {
    label: '회원 인증 관리',
    pk: ['ID'],
    audit: 'time',
  },
  VJ_DGT_RGD_ID_APRV_REQ: {
    label: '고향사랑 기부 포인트 신청관리',
    pk: ['APRV_REQ_ID'],
    audit: 'time',
  },
  NWD_POINT_GRANT: {
    label: '포인트 부여내역',
    pk: ['GRANTID'],
    audit: 'full',
  },
  NWD_POINT_GRANT_LOG: {
    label: '포인트 부여내역(변경 이력)',
    pk: ['LOGID'],
    audit: 'none',
  },
  VJ_DGT_PARTNERS: {
    label: '제휴처 정보/혜택 관리',
    pk: ['PARTNERID'],
    audit: 'full',
  },
  VJ_DGT_RGD_ID_STORE: {
    label: '제휴처 정보/혜택 관리(QR 대장)',
    pk: ['STORECODE'],
    audit: 'time',
  },
  VJ_DGT_COUPON: {
    label: '제휴처 쿠폰 관리',
    pk: ['COUPONID'],
    audit: 'full',
  },
  VJ_DGT_COUPON_CODE: {
    label: '제휴처 쿠폰 관리(쿠폰 코드)',
    pk: ['CODEID'],
    audit: 'full',
  },
  VJ_DGT_BADGE_POLICY: {
    label: '배지 정책 관리',
    pk: ['BADGEID'],
    audit: 'full',
  },
  VJ_DGT_BADGE_ACQUIRE: {
    label: '배지 획득 통계',
    pk: ['ACQUIREID'],
    audit: 'full',
  },
  NWD_TERMS_VERSION: {
    label: '나우다 약관 관리',
    pk: ['TMVID'],
    audit: 'full',
  },
  NWD_PAGE: {
    label: '페이지 관리',
    pk: ['PAGEID'],
    audit: 'full',
  },
  NWD_PAGE_REVISION: {
    label: '페이지 관리(게시 이력)',
    pk: ['REVID'],
    audit: 'none',
  },
  NWD_STAT_PARTNER: {
    label: '제휴처 통계 속성',
    pk: ['PARTNERID'],
    audit: 'full',
  },
  NWD_STAT_PROGRAM: {
    label: '특화프로그램',
    pk: ['PROGRAM_ID'],
    audit: 'full',
  },
  NWD_STAT_PROGRAM_PARTNER: {
    label: '특화프로그램 참여업체',
    pk: ['PROGRAM_ID', 'PARTNERID'],
    audit: 'full',
  },
  NWD_STAT_SETTING: {
    label: '통계 기준값',
    pk: ['SETTING_ID'],
    audit: 'full',
  },
  NWD_BOARD_POST: {
    label: '게시판(게시글)',
    pk: ['POSTID'],
    audit: 'full',
  },
  NWD_BOARD_ATTACH: {
    label: '게시판(첨부파일)',
    pk: ['ATTACHID'],
    audit: 'full',
  },
  NWD_ADMIN: {
    label: '관리자 계정 관리',
    pk: ['ADMIN_ID'],
    audit: 'full',
  },
  NWD_ROLE: {
    label: '권한 관리',
    pk: ['ROLE_ID'],
    audit: 'full',
  },
  NWD_ROLE_MENU: {
    label: '권한 관리(화면별 권한)',
    pk: ['ROLE_ID', 'MENU_ID'],
    audit: 'full',
  },
  NWD_CODE_GROUP: {
    label: '공통코드 관리(그룹)',
    pk: ['GROUP_ID'],
    audit: 'full',
  },
  NWD_CODE: {
    label: '공통코드 관리(코드)',
    pk: ['GROUP_ID', 'CODE'],
    audit: 'full',
  },
  NWD_BOARD: {
    label: '게시판 관리',
    pk: ['BOARD_ID'],
    audit: 'full',
  },
  NWD_BOARD_CATEGORY: {
    label: '게시판 관리(분류)',
    pk: ['CATEGORY_ID'],
    audit: 'full',
  },
  NWD_PRIVACY_LOG: {
    label: '개인정보 다운로드 이력',
    pk: ['LOGID'],
    audit: 'none',
  },
  NWD_MEMBER_DAILY_STAT: {
    label: '개인정보 삭제 내역',
    pk: ['STAT_DATE'],
    audit: 'none',
  },
  NWD_ADMIN_AUTH_CODE: {
    label: '로그인(2차 인증번호)',
    pk: ['AUTH_ID'],
    audit: 'none',
  },
  NWD_LOGIN_LOG: {
    label: '로그인(로그인 이력)',
    pk: ['LOG_ID'],
    audit: 'none',
  },
  NWD_FILE: {
    label: '업로드 파일 정보',
    pk: ['FILEID'],
    audit: 'none',
  },
  MOCK_VJ_CONTENTS: {
    label: '비짓제주 콘텐츠(모의)',
    pk: ['CONTENTSID'],
    audit: 'none',
  },
};

export const TABLE_ORDER: TableName[] = Object.keys(TABLE_META) as TableName[];

/** 테이블 행의 PK 값을 '|'로 이어 붙인 키 문자열 반환 */
export function pkOf<T extends TableName>(table: T, row: DbTables[T][number]): string {
  const rec = row as Record<string, unknown>;
  return TABLE_META[table].pk.map((col) => String(rec[col] ?? '')).join('|');
}
