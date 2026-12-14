/**
 * 고정 메뉴 레지스트리의 메뉴 ID 목록 (기획서 3.6절·5.1절 순서).
 * 게시판 메뉴(`brd_${BOARD_ID}`)는 NWD_BOARD에서 동적으로 생성한다.
 * 화면 컴포넌트를 import하지 않는 순수 상수 모듈로 분리해
 * menu.tsx ↔ integrity.ts 등 순환 참조를 방지한다.
 */
export const FIXED_MENU_IDS = [
  'banner',
  'theme',
  'event',
  'member',
  'verification',
  'aprvReq',
  'pointHistory',
  'partner',
  'coupon',
  'badge',
  'badgeAcquire',
  'terms',
  'page',
  'statistics',
  'statSetting',
  'admin',
  'role',
  'code',
  'boardAdmin',
  'privacyLog',
  'privacyDeletion',
  'dummyData',
  'showcase',
] as const;

export const ALL_MENU_IDS = FIXED_MENU_IDS;

export type FixedMenuId = (typeof FIXED_MENU_IDS)[number];
export type BoardMenuId = `brd_${string}`;
export type MenuId = FixedMenuId | BoardMenuId;
