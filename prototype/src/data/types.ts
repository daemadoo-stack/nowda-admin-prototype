import type { PageData } from './pageSchema';

// ───────── 공통 ─────────
export type YN = 'y' | 'n';              // 나우다 신규 테이블(소문자)
export type YNU = 'Y' | 'N';             // 회원 계열 테이블(대문자)
export type YMD = string;                // 'YYYYMMDD'
export type DateTime = string;           // 'YYYY-MM-DD HH:mm:ss'
export type FilePath = string;           // '/dummy/xxx.svg' 또는 'upload://F00000001'
export type LangCd = 'kr' | 'en' | 'jp' | 'cn' | 'zh';
export type LangSuffix = 'KR' | 'EN' | 'JP' | 'CN' | 'ZH';
export type LinkTarget = 'current' | 'new';

/** 언어별 컬럼 묶음: PerLang<'TITLE', string | null> → TITLE_KR … TITLE_ZH */
export type PerLang<P extends string, T> = { [K in `${P}_${LangSuffix}`]: T };

export type Audit = { OWNER: string; CREATED: DateTime; MODIFIER: string; CHANGED: DateTime };
export type TimeAudit = { CREATED: DateTime; CHANGED: DateTime };

/** 탈퇴 회원의 개인 식별 항목에 넣는 저장값(7.9절). 이름만은 WITHDRAWN_NAME */
export const ERASED = '*';
export const WITHDRAWN_NAME = '탈퇴회원';

// ───────── 회원 계열 ─────────
export type VjDgtRgdId = TimeAudit & {
  ID: string;
  NAME: string;
  GENDER: 'M' | 'F' | '*';               // [A-04]. '*' = 탈퇴 회원(T21, 7.9절)
  BIRTHYEAR: string;                     // 'YYYY'
  MOBILE: string;                        // '010-0123-4567', 외국인 '-'
  REGION: string;                        // 시·도 이름, 외국인 '해외'
  FRGN_YN: YNU;
  NATION: string | null;                 // ISO 3166-1 alpha-2, 외국인만. 탈퇴 회원은 '*'(내국인·외국인 모두, 7.9절)
  LVL: number;
  VERIFYCNT: number;
  HAS_ROUTE_PARAM: string | null;
  JEJULOVEPOINT: number;
  MARKETING_AGREE: YNU | null;           // null = 미응답
  MARKETING_AGREED_AT: DateTime | null;
  WITHDRAWN_AT: DateTime | null;         // [T21, D-23] 탈퇴일시. null = 보유 회원
};

/** 인증 이력 등록 구분. app = 앱 인증, admin = 관리자 등록(포인트 부여내역 방문인증 부여, D-42 Q-PNT-02) */
export type VerificateRegType = 'app' | 'admin';

export type VjDgtRgdIdVerificate = TimeAudit & {
  ID: string;
  STORECODE: string | null;              // 앱 인증은 필수, 관리자 등록은 null
  VJ_DGT_RGD_ID: string | null;
  PARTNERID: string | null;              // 인증 시점 스냅샷
  JEJULOVEPOINT: number;                 // 이 인증으로 받은 포인트(기록용 사본, 누적 기준은 포인트 부여내역 원장)
  REG_TYPE: VerificateRegType;           // [D-42] 새 컬럼
  USEYN: YNU;                            // [D-42] 새 컬럼. 'N' = 무효(관리자 등록분의 원장 내역 삭제 때만)
};

/** QR 대장(TagID). PARTNERID가 QR 연결의 기준(FK 제약 없음, L-01) */
export type VjDgtRgdIdStore = TimeAudit & {
  STORECODE: string;                     // TagID (PK)
  STORENAME: string | null;
  STORETYPE: string | null;              // 'QR'
  PARTNERID: string | null;
  USEYN: YN;
};

export type AprvSts = 'PEND' | 'APRV' | 'RJCT' | 'CNCL';
export type VjDgtRgdIdAprvReq = TimeAudit & {
  APRV_REQ_ID: string;
  APRV_REQ_TYPE: string;                 // 코드 aprvReqType
  VJ_DGT_RGD_ID: string;
  APRV_REQ_PNT: number;
  APRV_STS: AprvSts;
  APRV_ACTOR_ID: string | null;
  APRV_ACT_DTM: DateTime | null;
  APRV_RJCT_RSN: string | null;
  FILEPATH: FilePath | null;
  APRV_REQ_FROM_TYPE: string | null;     // 코드 aprvReqFromType
  APRV_REQ_MEMO: string | null;
  VERIFICATE_ID: string | null;
};

// ───────── 제휴처·쿠폰 ─────────
export type VjDgtPartner = Audit & {
  PARTNERID: string;
  CONTENTSID: string | null;
  THUMBNAIL: FilePath | null;
  LATITUDE: number | null;
  LONGITUDE: number | null;
  NAVER_PLACE_ID: string | null;
  STDAY: YMD | null;
  FNSDAY: YMD | null;
  REWARDPOINT: number;
  CATEGORY: string | null;               // 'tour,food'
  SUCCESS_IMAGE: FilePath | null;
  LOCATION_AUTHYN: YN;
  AUTH_RADIUS: number | null;
  USEYN: YN;
} & PerLang<'PARTNERNAME', string | null>
  & PerLang<'SUMMARY', string | null>
  & PerLang<'DETAIL_DESCRIPTION', string | null>   // HTML
  & PerLang<'BENEFIT_STEP1', string | null>
  & PerLang<'BENEFIT_STEP2', string | null>
  & PerLang<'USEYN', YN>;

export type IssueType = 'common' | 'individual';
export type VjDgtCoupon = Audit & {
  COUPONID: string;
  COUPON_NAME_KR: string;
  PARTNERID: string;
  LINK_URL: string | null;
  STDAY: YMD;
  FNSDAY: YMD;
  ISSUE_TYPE: IssueType;
  COMMON_CODE: string | null;
  USEYN: YN;
} & Omit<PerLang<'COUPON_NAME', string | null>, 'COUPON_NAME_KR'>
  & PerLang<'DETAIL_DESCRIPTION', string | null>
  & PerLang<'USEYN', YN>;

export type CodeStatus = 'wait' | 'issued' | 'used';
export type VjDgtCouponCode = Audit & {
  CODEID: string;
  COUPONID: string;
  COUPON_CODE: string;
  CODE_STATUS: CodeStatus;
  VJ_DGT_RGD_ID: string | null;
  ISSUED_DATE: DateTime | null;
  USED_DATE: DateTime | null;            // 최초 사용 시각
  USER_NAME: string | null;              // 발급 시점 이름 스냅샷
  USE_COUNT: number;
  LAST_USED_AT: DateTime | null;
  USEYN: YN;
};

// ───────── 배지 ─────────
export type GoodsType = 'none' | 'offline' | 'online';
export type VjDgtBadgePolicy = Audit & {
  BADGEID: string;
  BADGE_NAME_KR: string;
  STDAY: YMD;
  FNSDAY: YMD;
  MISSIONYN: YN;
  GOODS_TYPE: GoodsType;
  GOODS_URL: string | null;
  GOAL_COUNT: number;
  REWARDPOINT: number;
  BADGE_IMAGE: FilePath | null;
  TARGET_SCOPE: 'all' | 'select';
  TARGET_PARTNERIDS: string[];           // 현행 TARGET_CONTENTSIDS. DB는 JSON 문자열
  USEYN: YN;
} & Omit<PerLang<'BADGE_NAME', string | null>, 'BADGE_NAME_KR'>
  & PerLang<'DETAIL_DESCRIPTION', string | null>
  & PerLang<'USEYN', YN>;

export type VjDgtBadgeAcquire = Audit & {
  ACQUIREID: string;
  BADGEID: string;
  VJ_DGT_RGD_ID: string;
  USER_NAME: string | null;              // 획득 시점 스냅샷
  USER_PHONE: string | null;             // 획득 시점 스냅샷
  ACQUIRE_DATE: DateTime;
  GOODS_RECEIVEYN: YN;
  USEYN: YN;
};

// ───────── 메인페이지·이벤트 ─────────
export type VjDgtBanner = Audit & {      // 물리 삭제 허용
  BANNERID: string;
  LANGCD: LangCd;
  BANNER_NAME: string;
  BANNER_SUBTITLE: string | null;
  BANNER_IMAGE: FilePath | null;
  STDAY: YMD | null;
  FNSDAY: YMD | null;
  LINK_VALUE: string | null;
  LINK_TARGET: LinkTarget;
  SORT_ORDER: number;
  USEYN: YN;
};

export type VjDgtThemeTravel = Audit & { // 물리 삭제 허용
  THEMEID: string;
  LANGCD: LangCd;
  TITLE: string;
  CONTENTSID: string | null;
  STDAY: YMD | null;
  FNSDAY: YMD | null;
  LINK_TARGET: LinkTarget;
  SORT_ORDER: number;
  USEYN: YN;
};

export type DetailType = 'content' | 'external';
export type VjDgtEvent = Audit & {
  EVENTID: string;
  TITLE_KR: string;
  BANNER_IMAGE: FilePath | null;
  STDAY: YMD;
  FNSDAY: YMD;
  DETAIL_TYPE: DetailType;
  LINK_VALUE: string | null;
  LINK_TARGET: LinkTarget;
  USEYN: YN;
  SORT_ORDER: number;
} & Omit<PerLang<'TITLE', string | null>, 'TITLE_KR'>
  & PerLang<'CONTENT', string | null>    // HTML
  & PerLang<'USEYN', YN>;

// ───────── 공통 기능(신규) ─────────
export type NwdAdmin = Audit & {
  ADMIN_ID: string;
  ADMIN_NAME: string;
  PASSWORD: string;                      // 프로토타입 평문. 실제는 해시
  EMAIL: string | null;                  // 필수·유일. 2차 인증번호 수신(D-16). 새 DB는 NOT NULL. 프로토타입 시드 시험 계정 noemail만 null(D-18)
  ROLE_ID: string;                       // → NWD_ROLE
  USEYN: YN;
  LAST_LOGIN_AT: DateTime | null;
};

export type NwdRole = Audit & {
  ROLE_ID: string;
  ROLE_NAME: string;
  DESCRIPTION: string | null;
  SYSTEM_YN: YN;                         // 'y' = 최고관리자(모든 권한, 수정·삭제 불가)
  USEYN: YN;                             // 'n' = 삭제된 권한
};

export type NwdRoleMenu = Audit & {
  ROLE_ID: string;
  MENU_ID: string;                       // 메뉴 레지스트리 MenuItem.id
  READ_YN: YN;
  UPDATE_YN: YN;                         // 수정
  DOWNLOAD_YN: YN;                       // 다운로드(엑셀)
};

export type NwdCodeGroup = Audit & {
  GROUP_ID: string;
  GROUP_NAME: string;
  DESCRIPTION: string | null;
  SYSTEM_YN: YN;
  USEYN: YN;
};

export type NwdCode = Audit & {
  GROUP_ID: string;
  CODE: string;
  CODE_NAME: string;
  SORT_ORDER: number;
  USEYN: YN;
};

export type NwdFile = {
  FILEID: string;
  FILE_NAME: string;
  FILE_SIZE: number;                     // byte
  MIME_TYPE: string;
  WIDTH: number | null;
  HEIGHT: number | null;
  UPLOADED_AT: DateTime;
  UPLOADED_BY: string;
  USEYN: YN;
};                                       // 본문(data URL)은 IndexedDB 'file:{FILEID}'

export type PrivacyReason = '상품 발송' | '민원 처리' | '운영 통계 작성' | '기타';
export type NwdPrivacyLog = {
  LOGID: string;
  ADMIN_ID: string;
  SCREEN_ID: string;                     // 'MEM-01' 등
  REASON: PrivacyReason;
  REASON_DETAIL: string | null;
  ROW_COUNT: number;
  CONDITIONS: string;                    // 검색 조건 요약
  CREATED: DateTime;
};

/** 2차 인증번호(D-16). 확인은 관리자별 가장 최근 행만 */
export type NwdAdminAuthCode = {
  AUTH_ID: string;                       // 'AUT' + 8자리
  ADMIN_ID: string;                      // → NWD_ADMIN
  CODE_HASH: string;                     // 프로토타입은 번호 평문(숫자·영문 소문자 6자리). 실제는 해시
  SENT_AT: DateTime;
  EXPIRE_AT: DateTime;                   // SENT_AT + 5분
  FAIL_CNT: number;                      // 5가 되면 무효
  USED_YN: YN;                           // 'y' = 사용함(무효)
  CHANNEL: 'email';                      // 나중에 'otp' 등 추가
};

export type LoginResult = 'success' | 'password_fail' | 'mfa_fail' | 'timeout';  // 성공 / 비밀번호 실패 / 2차 인증 실패 / 시간 초과

/** 로그인·인증 결과 이력(D-16). 조회 화면은 범위 밖 */
export type NwdLoginLog = {
  LOG_ID: string;                        // 'LGN' + 8자리
  ADMIN_ID: string;                      // 입력한 아이디(FK 없음)
  LOGIN_AT: DateTime;
  RESULT: LoginResult;
  IP: string | null;                     // 프로토타입 null
};

/** 프로토타입 전용: 비짓제주 콘텐츠 흉내 */
export type MockVjContent = {
  CONTENTSID: string;
  TITLE_KR: string;
  CONTENTS_TYPE: '관광지' | '음식점' | '카페' | '쇼핑' | '숙박' | '테마여행';
  ADDRESS: string;
  LATITUDE: number;
  LONGITUDE: number;
  THUMBNAIL: FilePath;
};

/** 일별 회원 집계(개인정보 삭제 내역, D-23, T21). 하루 1행, 배치만 쓴다. 정의는 6.20절 */
export type NwdMemberDailyStat = {
  STAT_DATE: YMD;                        // 대상일자 'YYYYMMDD' (PK)
  JOIN_CNT: number;                      // 가입자 수
  WITHDRAW_CNT: number;                  // 탈퇴자 수
  TOTAL_CNT: number;                     // 그날 끝 기준 총 보유수
  RUN_AT: DateTime;                      // 집계(재집계) 실행 일시 'YYYY-MM-DD HH:mm:ss'
};

// ───────── 약관(신규, D-19, T16) ─────────
export type NwdTermsVersion = Audit & {
  TMVID: string;                         // 'TMV' + 6자리
  TERMS_TYPE: string;                    // 코드 termsType
  VERSION_NO: number;                    // 종류 안 1부터. 같은 종류 최대값(삭제 포함) + 1
  EFFECT_DAY: YMD;                       // 시행일
  CONFIRMYN: YN;                         // 'n' 작성 중, 'y' 시행 확정
  CONFIRMED_AT: DateTime | null;
  CONFIRMED_BY: string | null;           // → NWD_ADMIN
  BASE_TMVID: string | null;             // 복사한 버전(첫 버전은 null)
  CHANGE_SUMMARY: string | null;         // 개정 요약(관리용, 국문)
  TITLE_KR: string;
  USEYN: YN;                             // 'n' = 삭제된 버전(복구 없음)
} & Omit<PerLang<'TITLE', string | null>, 'TITLE_KR'>
  & PerLang<'CONTENT', string | null>;   // HTML. CONTENT_KR은 저장 시 필수

export type TermsStatus = 'draft' | 'scheduled' | 'active' | 'ended' | 'deleted';  // 작성 중 / 시행 예정 / 시행 중 / 종료 / 삭제됨 (계산값, 저장 안 함)

// ───────── 게시판(신규, D-20, T17) ─────────
export type NwdBoard = Audit & {
  BOARD_ID: string;                      // PK. 메뉴 ID = 'brd_' + BOARD_ID
  BOARD_NAME: string;                    // 메뉴명
  DESCRIPTION: string | null;
  SORT_ORDER: number;                    // 메뉴 순서
  USE_MULTILANG_YN: YN;                  // ① 다국어 사용
  USE_CATEGORY_YN: YN;                   // ② 분류·상단 고정
  USE_PERIOD_YN: YN;                     // ③ 게시 기간·예약
  USE_ATTACH_YN: YN;                     // ④ 첨부파일·대표 이미지
  ATTACH_MAX_CNT: number;                // 1~10
  USEYN: YN;                             // 'n' = 삭제된 게시판(메뉴 숨김)
};

export type NwdBoardCategory = Audit & {
  CATEGORY_ID: string;                   // 'BCT' + 6자리
  BOARD_ID: string;                      // → NWD_BOARD
  CATEGORY_NAME_KR: string;
  SORT_ORDER: number;
  USEYN: YN;
} & Omit<PerLang<'CATEGORY_NAME', string | null>, 'CATEGORY_NAME_KR'>;

export type NwdBoardPost = Audit & {
  POSTID: string;                        // 'PST' + 6자리
  BOARD_ID: string;                      // → NWD_BOARD
  CATEGORY_ID: string | null;            // → NWD_BOARD_CATEGORY (같은 게시판)
  PIN_YN: YN;                            // 상단 고정
  POST_STDT: DateTime | null;            // 게시 시작 일시('YYYY-MM-DD HH:mm:00')
  POST_FNDT: DateTime | null;            // 게시 종료 일시
  THUMBNAIL: FilePath | null;            // 대표 이미지
  TITLE_KR: string;
  USEYN: YN;                             // 'n' = 미게시
} & Omit<PerLang<'TITLE', string | null>, 'TITLE_KR'>
  & PerLang<'CONTENT', string | null>    // HTML
  & PerLang<'USEYN', YN>;                // 해당 언어 앱 노출(다국어 N 게시판은 KR만 'y')

export type NwdBoardAttach = Audit & {
  ATTACHID: string;                      // 'BAT' + 8자리
  POSTID: string;                        // → NWD_BOARD_POST
  FILE_PATH: FilePath;                   // 'upload://F…' 또는 '/dummy/…'
  FILE_NAME: string;
  FILE_SIZE: number;                     // byte
  SORT_ORDER: number;
  USEYN: YN;                             // 'n' = 연결 해제
};

export type PostStatus = 'published' | 'scheduled' | 'ended' | 'unpublished'; // 게시 중 / 게시 예정 / 게시 종료 / 미게시

// ───────── 페이지(신규, D-21, T18) ─────────
export type NwdPage = Audit & {
  PAGEID: string;                        // PK. 사용자 페이지가 이 값으로 찾음
  PAGE_NAME: string;
  DESCRIPTION: string | null;
  DRAFT_DATA: PageData;                  // 작성 중 블록 데이터(7.8절). DB는 JSON(CLOB)
  DRAFT_CHANGED: DateTime;
  PUBLISHED_REV: number | null;          // 현재 게시본 번호(없으면 미게시)
  USEYN: YN;                             // 'n' = 삭제된 페이지
};

export type NwdPageRevision = {          // 게시 이력. 추가만 하고 고치거나 지우지 않음
  REVID: string;                         // 'PRV' + 8자리
  PAGEID: string;                        // → NWD_PAGE
  REV_NO: number;                        // 페이지 안 1부터
  DATA: PageData;                        // 게시본 블록 데이터(7.8절)
  PUBLISHED_AT: DateTime;
  PUBLISHED_BY: string;                  // → NWD_ADMIN
  MEMO: string | null;                   // 게시 메모(200자)
  RESTORED_FROM_REV: number | null;      // 되돌리기로 만든 게시본이면 원래 번호
};

// ───────── 포인트 부여내역(신규, D-42, T38) ─────────
export type PointType = 'VISIT' | 'TAMNA' | 'BADGE' | 'HOMETOWN' | 'PLEDGE';  // 방문인증 / 탐나는전 / 배지획득 / 고향사랑기부제 / 가입 서약 (공통코드 pointType)
export type GrantMethod = 'auto' | 'approval' | 'manual';          // 자동 / 신청 승인 / 관리자 부여

export type NwdPointGrant = Audit & {
  GRANTID: string;                       // 'PNT' + 8자리
  VJ_DGT_RGD_ID: string;                 // → VJ_DGT_RGD_ID
  POINT_TYPE: PointType;                 // → NWD_CODE(pointType)
  POINT: number;                         // 1~100,000 정수
  GRANT_METHOD: GrantMethod;
  GRANT_AT: DateTime;
  GRANTED_BY: string | null;             // manual·approval = 관리자 ID, auto = null
  PARTNERID: string | null;              // VISIT만
  VERIFICATE_ID: string | null;          // VISIT만 — auto = 앱 인증, manual = 관리자 등록 인증
  APRV_REQ_ID: string | null;            // approval HOMETOWN만
  BADGEID: string | null;                // BADGE만
  ACQUIREID: string | null;              // auto BADGE만
  MEMO: string | null;                   // 500바이트
  USEYN: YN;                             // 'n' = 삭제(되살리지 않음)
};

export type PointGrantSnapshot = {
  POINT: number;
  PARTNERID: string | null;
  BADGEID: string | null;
  MEMO: string | null;
  USEYN: YN;
};

export type NwdPointGrantLog = {         // 수정·삭제마다 1행. insert만 한다
  LOGID: string;                         // 'PGL' + 8자리
  GRANTID: string;                       // → NWD_POINT_GRANT
  ACTION: 'update' | 'delete';
  BEFORE: PointGrantSnapshot;
  AFTER: PointGrantSnapshot;
  REASON: string;                        // 300바이트
  ADMIN_ID: string;                      // → NWD_ADMIN
  CREATED: DateTime;
};

// ───────── 통계 설정 (D-44, 확정) ─────────
/** 제휴처 통계 속성. 제휴처당 0~1행. 행이 없으면 운영 구분 '미지정', 단가 0으로 계산(6.22 S-14·S-15) */
export type StatOwnerType = 'public' | 'private' | 'event';          // 공영 / 민영 / 행사
export type NwdStatPartner = Audit & {
  PARTNERID: string;                     // PK, FK → VJ_DGT_PARTNERS (F-42)
  OWNER_TYPE: StatOwnerType | null;      // null = 미지정
  BENEFIT_AMT: number | null;            // 고객혜택 단가(원, 0~10,000,000)
  SPEND_AMT: number | null;              // 제휴처(고객) 소비 단가(원)
  EXPECTED_AMT: number | null;           // 예상추정소비 단가(원, 동행자 소비 포함)
};

/** 특화프로그램. 삭제 = USEYN 'n' */
export type NwdStatProgram = Audit & {
  PROGRAM_ID: string;                    // 'SPG' + 6자리
  PROGRAM_NAME: string;                  // 50자 이내
  USEYN: YN;
};

/** 특화프로그램 참여 제휴처. 빼기 = USEYN 'n'(다시 추가하면 되살림) */
export type NwdStatProgramPartner = Audit & {
  PROGRAM_ID: string;                    // FK → NWD_STAT_PROGRAM (F-43)
  PARTNERID: string;                     // FK → VJ_DGT_PARTNERS (F-44)
  START_DATE: YMD | null;                // 참여 시작일. null = 처음부터
  USEYN: YN;
};

/** 통계 기준값. 지금은 SETTING_ID 'STEP2' 한 행(2단계 기준, 6.22 S-16) */
export type NwdStatSetting = Audit & {
  SETTING_ID: 'STEP2';
  STEP2_MIN_COUNT: number;               // 누적 인증 횟수 기준(1~100)
  STEP2_START: YMD;                      // 적용 시작일
  STEP2_OWNER_TYPES: string;             // 쉼표 구분 StatOwnerType, 1개 이상(예 'public')
  STEP2_CATEGORIES: string;              // 쉼표 구분 nowdaSpotCategory 코드(etc 제외). '' = 모든 분류
};

export type DbTables = {
  NWD_ADMIN: NwdAdmin[];
  NWD_ROLE: NwdRole[];
  NWD_ROLE_MENU: NwdRoleMenu[];
  NWD_CODE_GROUP: NwdCodeGroup[];
  NWD_CODE: NwdCode[];
  NWD_FILE: NwdFile[];
  NWD_PRIVACY_LOG: NwdPrivacyLog[];
  NWD_MEMBER_DAILY_STAT: NwdMemberDailyStat[];
  NWD_ADMIN_AUTH_CODE: NwdAdminAuthCode[];
  NWD_LOGIN_LOG: NwdLoginLog[];
  MOCK_VJ_CONTENTS: MockVjContent[];
  VJ_DGT_RGD_ID: VjDgtRgdId[];
  VJ_DGT_RGD_ID_VERIFICATE: VjDgtRgdIdVerificate[];
  VJ_DGT_RGD_ID_STORE: VjDgtRgdIdStore[];
  VJ_DGT_RGD_ID_APRV_REQ: VjDgtRgdIdAprvReq[];
  VJ_DGT_PARTNERS: VjDgtPartner[];
  VJ_DGT_COUPON: VjDgtCoupon[];
  VJ_DGT_COUPON_CODE: VjDgtCouponCode[];
  VJ_DGT_BADGE_POLICY: VjDgtBadgePolicy[];
  VJ_DGT_BADGE_ACQUIRE: VjDgtBadgeAcquire[];
  VJ_DGT_BANNER: VjDgtBanner[];
  VJ_DGT_THEME_TRAVEL: VjDgtThemeTravel[];
  VJ_DGT_EVENT: VjDgtEvent[];
  NWD_TERMS_VERSION: NwdTermsVersion[];
  NWD_BOARD: NwdBoard[];
  NWD_BOARD_CATEGORY: NwdBoardCategory[];
  NWD_BOARD_POST: NwdBoardPost[];
  NWD_BOARD_ATTACH: NwdBoardAttach[];
  NWD_PAGE: NwdPage[];
  NWD_PAGE_REVISION: NwdPageRevision[];
  NWD_POINT_GRANT: NwdPointGrant[];
  NWD_POINT_GRANT_LOG: NwdPointGrantLog[];
  NWD_STAT_PARTNER: NwdStatPartner[];
  NWD_STAT_PROGRAM: NwdStatProgram[];
  NWD_STAT_PROGRAM_PARTNER: NwdStatProgramPartner[];
  NWD_STAT_SETTING: NwdStatSetting[];
};
export type TableName = keyof DbTables;
