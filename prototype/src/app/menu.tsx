import type React from 'react';
import { AprvReqPage } from '../features/aprvReq/AprvReqPage';
import { BadgePage } from '../features/badge/BadgePage';
import { BadgeAcquirePage } from '../features/badgeAcquire/BadgeAcquirePage';
import { BannerPage } from '../features/banner/BannerPage';
import { CouponPage } from '../features/coupon/CouponPage';
import { EventPage } from '../features/event/EventPage';
import { MemberListPage } from '../features/member/MemberListPage';
import { PartnerPage } from '../features/partner/PartnerPage';
import { AdminPage } from '../features/system/admin/AdminPage';
import { CodePage } from '../features/system/code/CodePage';
import { DummyDataPage } from '../features/system/dummyData/DummyDataPage';
import { PrivacyDeletionPage } from '../features/system/privacyDeletion/PrivacyDeletionPage';
import { PrivacyLogPage } from '../features/system/privacyLog/PrivacyLogPage';
import { RolePage } from '../features/system/role/RolePage';
import { ShowcasePage } from '../features/system/showcase/ShowcasePage';
import { TermsPage } from '../features/terms/TermsPage';
import { ThemePage } from '../features/theme/ThemePage';
import { VerificationListPage } from '../features/verification/VerificationListPage';
import { NotReady } from '../pages/NotReady';
import type { MenuId } from './menuIds';

export type TopMenuId = 'nowda' | 'system';

export type MenuItem = {
  id: MenuId;
  screenId: string;
  label: string;
  component: React.ComponentType;
  privacy?: boolean;
  caps: { update: boolean; download: boolean };
  taskId: string;
};

export type MenuGroup = {
  id: string;
  label: string;
  items: MenuItem[];
  leaf?: boolean;
};

export type TopMenu = {
  id: TopMenuId;
  label: string;
  groups: MenuGroup[];
};

export type MenuLookupEntry = {
  item: MenuItem;
  group: MenuGroup;
  top: TopMenu;
};

export function makeNotReady(screenId: string, label: string, taskId: string): React.ComponentType {
  const Placeholder: React.FC = () => <NotReady screenId={screenId} label={label} taskId={taskId} />;
  Placeholder.displayName = `NotReady_${screenId}`;
  return Placeholder;
}

/**
 * 메뉴 레지스트리 (기획서 3.6절·5.1절 순서·값 그대로)
 * 뒤 작업에서 해당 항목의 component만 교체하면 된다.
 */
export const MENU_TREE: TopMenu[] = [
  {
    id: 'nowda',
    label: '나우다 관리',
    groups: [
      {
        id: 'mainPage',
        label: '메인페이지 관리',
        items: [
          { id: 'banner', screenId: 'MAIN-01', label: '메인 배너 관리', component: BannerPage, caps: { update: true, download: false }, taskId: 'T07' },
          { id: 'theme', screenId: 'MAIN-02', label: '테마여행 관리', component: ThemePage, caps: { update: true, download: false }, taskId: 'T07' },
        ],
      },
      {
        id: 'eventGroup',
        label: '나우다 이벤트 관리',
        leaf: true,
        items: [
          { id: 'event', screenId: 'EVT-01', label: '나우다 이벤트 관리', component: EventPage, caps: { update: true, download: false }, taskId: 'T08' },
        ],
      },
      {
        id: 'memberGroup',
        label: '회원 관리',
        items: [
          { id: 'member', screenId: 'MEM-01', label: '발급 회원 관리', component: MemberListPage, privacy: true, caps: { update: false, download: true }, taskId: 'T03' },
          { id: 'verification', screenId: 'MEM-02', label: '회원 인증 관리', component: VerificationListPage, privacy: true, caps: { update: false, download: true }, taskId: 'T03' },
          { id: 'aprvReq', screenId: 'MEM-03', label: '고향사랑 기부 포인트 신청관리', component: AprvReqPage, privacy: true, caps: { update: true, download: false }, taskId: 'T09' },
        ],
      },
      {
        id: 'partnerGroup',
        label: '제휴처 관리',
        items: [
          { id: 'partner', screenId: 'PTN-01', label: '제휴처 정보/혜택 관리', component: PartnerPage, caps: { update: true, download: false }, taskId: 'T10' },
          { id: 'coupon', screenId: 'PTN-03', label: '제휴처 쿠폰 관리', component: CouponPage, privacy: true, caps: { update: true, download: true }, taskId: 'T12' },
        ],
      },
      {
        id: 'badgeGroup',
        label: '배지 관리',
        items: [
          { id: 'badge', screenId: 'BDG-01', label: '배지 정책 관리', component: BadgePage, caps: { update: true, download: false }, taskId: 'T14' },
          { id: 'badgeAcquire', screenId: 'BDG-03', label: '배지 획득 통계', component: BadgeAcquirePage, privacy: true, caps: { update: true, download: true }, taskId: 'T15' },
        ],
      },
      {
        id: 'termsGroup',
        label: '나우다 약관 관리',
        leaf: true,
        items: [
          { id: 'terms', screenId: 'TRM-01', label: '나우다 약관 관리', component: TermsPage, caps: { update: true, download: false }, taskId: 'T16' },
        ],
      },
    ],
  },
  {
    id: 'system',
    label: '시스템 관리',
    groups: [
      {
        id: 'adminGroup',
        label: '관리자 계정 관리',
        leaf: true,
        items: [
          { id: 'admin', screenId: 'SYS-01', label: '관리자 계정 관리', component: AdminPage, caps: { update: true, download: false }, taskId: 'T05' },
        ],
      },
      {
        id: 'roleGroup',
        label: '권한 관리',
        leaf: true,
        items: [
          { id: 'role', screenId: 'SYS-03', label: '권한 관리', component: RolePage, caps: { update: true, download: false }, taskId: 'T05' },
        ],
      },
      {
        id: 'codeGroup',
        label: '공통코드 관리',
        leaf: true,
        items: [
          { id: 'code', screenId: 'SYS-05', label: '공통코드 관리', component: CodePage, caps: { update: true, download: false }, taskId: 'T06' },
        ],
      },
      {
        id: 'privacyLogGroup',
        label: '개인정보 다운로드 이력',
        leaf: true,
        items: [
          { id: 'privacyLog', screenId: 'SYS-06', label: '개인정보 다운로드 이력', component: PrivacyLogPage, caps: { update: false, download: false }, taskId: 'T06' },
        ],
      },
      {
        id: 'privacyDeletionGroup',
        label: '개인정보 삭제 내역',
        leaf: true,
        items: [
          { id: 'privacyDeletion', screenId: 'SYS-09', label: '개인정보 삭제 내역', component: PrivacyDeletionPage, caps: { update: false, download: true }, taskId: 'T21' },
        ],
      },
      {
        id: 'prototypeGroup',
        label: '프로토타입 전용',
        items: [
          { id: 'dummyData', screenId: 'SYS-07', label: '더미 데이터 관리', component: DummyDataPage, caps: { update: true, download: false }, taskId: 'T02' },
          { id: 'showcase', screenId: 'SYS-08', label: '공통 컴포넌트 견본', component: ShowcasePage, caps: { update: false, download: false }, taskId: 'T04' },
        ],
      },
    ],
  },
];

export const ALL_MENUS: MenuItem[] = MENU_TREE.flatMap((top) =>
  top.groups.flatMap((group) => group.items)
);

const menuLookup = new Map<string, MenuLookupEntry>();
for (const top of MENU_TREE) {
  for (const group of top.groups) {
    for (const item of group.items) {
      menuLookup.set(item.id, { item, group, top });
    }
  }
}

export function findMenu(menuId: string): MenuLookupEntry | undefined {
  return menuLookup.get(menuId);
}
