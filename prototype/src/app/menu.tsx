import type React from 'react';
import { useMemo } from 'react';
import { useDb } from '../data/db';
import type { NwdBoard } from '../data/types';
import { AprvReqPage } from '../features/aprvReq/AprvReqPage';
import { BadgePage } from '../features/badge/BadgePage';
import { BadgeAcquirePage } from '../features/badgeAcquire/BadgeAcquirePage';
import { BannerPage } from '../features/banner/BannerPage';
import { BoardPostPage } from '../features/board/BoardPostPage';
import { CouponPage } from '../features/coupon/CouponPage';
import { EventPage } from '../features/event/EventPage';
import { MemberListPage } from '../features/member/MemberListPage';
import { PagePage } from '../features/page/PagePage';
import { PartnerPage } from '../features/partner/PartnerPage';
import { PointHistoryPage } from '../features/pointHistory/PointHistoryPage';
import { StatSettingPage } from '../features/statistics/setting/StatSettingPage';
import { StatisticsPage } from '../features/statistics/StatisticsPage';
import { AdminPage } from '../features/system/admin/AdminPage';
import { BoardAdminPage } from '../features/system/boardAdmin/BoardAdminPage';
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
 * 게시판 ID별 화면 컴포넌트 참조를 고정(메모)해
 * NWD_BOARD가 갱신되어도 열려 있는 게시판 탭 상태가 언마운트되지 않게 한다.
 */
const boardComponentCache = new Map<string, React.ComponentType>();

function getBoardPostComponent(boardId: string): React.ComponentType {
  const cached = boardComponentCache.get(boardId);
  if (cached) return cached;
  const BoundBoardPostPage: React.FC = () => <BoardPostPage boardId={boardId} />;
  BoundBoardPostPage.displayName = `BoardPostPage_${boardId}`;
  boardComponentCache.set(boardId, BoundBoardPostPage);
  return BoundBoardPostPage;
}

/**
 * 고정 메뉴 레지스트리 (기획서 3.6절·5.1절 순서·값 그대로)
 * 나우다 관리 맨 끝 '게시판' 그룹은 NWD_BOARD에서 동적으로 생성한다.
 */
export const FIXED_MENU_TREE: TopMenu[] = [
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
          { id: 'pointHistory', screenId: 'MEM-04', label: '포인트 부여내역', component: PointHistoryPage, privacy: true, caps: { update: true, download: true }, taskId: 'T38' },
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
      {
        id: 'pageGroup',
        label: '페이지 관리',
        leaf: true,
        items: [
          { id: 'page', screenId: 'PGE-01', label: '페이지 관리', component: PagePage, caps: { update: true, download: false }, taskId: 'T18' },
        ],
      },
      {
        id: 'statGroup',
        label: '통계',
        items: [
          {
            id: 'statistics',
            screenId: 'STA-01',
            label: '나우다 통계',
            component: StatisticsPage,
            caps: { update: false, download: true },
            taskId: 'T43~T48',
          },
          {
            id: 'statSetting',
            screenId: 'STA-02',
            label: '통계 기준 설정',
            component: StatSettingPage,
            caps: { update: true, download: false },
            taskId: 'T42',
          },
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
        id: 'boardAdminGroup',
        label: '게시판 관리',
        leaf: true,
        items: [
          { id: 'boardAdmin', screenId: 'BRD-01', label: '게시판 관리', component: BoardAdminPage, caps: { update: true, download: false }, taskId: 'T17' },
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

/**
 * 고정 메뉴 트리에 사용여부 Y 게시판(NWD_BOARD) 메뉴를 붙여 동적 트리를 생성한다 (기획서 3.6절).
 * - 사용여부 Y 게시판이 0개이면 '게시판' 그룹을 넣지 않는다.
 * - 정렬: SORT_ORDER 오름차순 → BOARD_ID 오름차순
 */
export function buildMenuTree(boards: readonly NwdBoard[]): TopMenu[] {
  const activeBoardItems: MenuItem[] = boards
    .filter((b) => b.USEYN === 'y')
    .sort((a, b) => {
      if (a.SORT_ORDER !== b.SORT_ORDER) return a.SORT_ORDER - b.SORT_ORDER;
      return a.BOARD_ID.localeCompare(b.BOARD_ID);
    })
    .map((board) => ({
      id: `brd_${board.BOARD_ID}` as MenuId,
      screenId: 'BRD-03',
      label: board.BOARD_NAME,
      component: getBoardPostComponent(board.BOARD_ID),
      caps: { update: true, download: false },
      taskId: 'T17',
    }));

  return FIXED_MENU_TREE.map((top) => {
    if (top.id !== 'nowda' || activeBoardItems.length === 0) {
      return top;
    }
    return {
      ...top,
      groups: [
        ...top.groups,
        {
          id: 'boardGroup',
          label: '게시판',
          items: activeBoardItems,
        },
      ],
    };
  });
}

/** 저장소 현재 값으로 동적 메뉴 트리 계산 (비반응형, 훅 외부에서 사용) */
export function getMenuTree(): TopMenu[] {
  return buildMenuTree(useDb.getState().tables.NWD_BOARD);
}

/** 주어진 트리(또는 현재 트리)의 모든 메뉴 항목을 평탄화해 반환 */
export function getAllMenus(tree: readonly TopMenu[] = getMenuTree()): MenuItem[] {
  return tree.flatMap((top) => top.groups.flatMap((group) => group.items));
}

/** 주어진 트리에서 menuId 항목 검색 */
export function findMenuIn(
  tree: readonly TopMenu[],
  menuId: string
): MenuLookupEntry | undefined {
  for (const top of tree) {
    for (const group of top.groups) {
      for (const item of group.items) {
        if (item.id === menuId) {
          return { item, group, top };
        }
      }
    }
  }
  return undefined;
}

/** 현재 저장소 기준 menuId 항목 검색 (비반응형) */
export function findMenu(menuId: string): MenuLookupEntry | undefined {
  return findMenuIn(getMenuTree(), menuId);
}

/** NWD_BOARD 변경에 반응하는 동적 메뉴 트리 훅 */
export function useMenuTree(): TopMenu[] {
  const boards = useDb((s) => s.tables.NWD_BOARD);
  return useMemo(() => buildMenuTree(boards), [boards]);
}

/** NWD_BOARD 변경에 반응하는 전체 메뉴 항목 배열 훅 */
export function useAllMenus(): MenuItem[] {
  const tree = useMenuTree();
  return useMemo(() => getAllMenus(tree), [tree]);
}
