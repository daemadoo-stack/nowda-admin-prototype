/**
 * 메뉴 레지스트리의 전체 메뉴 ID 목록 (기획서 3.6절·5.1절 순서).
 * 화면 컴포넌트를 import하지 않는 순수 상수 모듈로 분리해
 * menu.tsx ↔ integrity.ts 등 순환 참조를 방지한다.
 */
export const ALL_MENU_IDS = [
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
  'terms',
  'admin',
  'role',
  'code',
  'privacyLog',
  'privacyDeletion',
  'dummyData',
  'showcase',
] as const;

export type MenuId = (typeof ALL_MENU_IDS)[number];
