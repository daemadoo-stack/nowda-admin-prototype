import { useEffect, useRef, useState } from 'react';
import { useDb } from '../data/db';
import { useAuthStore } from './authStore';
import { HeaderBar } from './HeaderBar';
import { findMenuIn, getMenuTree, useMenuTree } from './menu';
import { hasTopMenuAccess } from './permission';
import { SideMenu } from './SideMenu';
import { TabBar } from './TabBar';
import { parseHashMenuId, syncHashToTab, useTabsStore } from './tabsStore';
import { getMessageApi, validateSession } from './unsaved';

const SIDE_COLLAPSED_KEY = 'nowda-admin-side-collapsed';

function readSideCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDE_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

function writeSideCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(SIDE_COLLAPSED_KEY, collapsed ? '1' : '0');
  } catch {
    // localStorage unavailable
  }
}

export function AppLayout() {
  const session = useAuthStore((s) => s.session);
  const admins = useDb((s) => s.tables.NWD_ADMIN);
  const roles = useDb((s) => s.tables.NWD_ROLE);
  const roleMenus = useDb((s) => s.tables.NWD_ROLE_MENU);
  const menuTree = useMenuTree();

  const selectedTopMenu = useTabsStore((s) => s.selectedTopMenu);
  const setSelectedTopMenu = useTabsStore((s) => s.setSelectedTopMenu);

  const [sideCollapsed, setSideCollapsed] = useState<boolean>(readSideCollapsed);
  const prevBoardMenuIdsRef = useRef<Set<string> | null>(null);

  const handleToggleSide = () => {
    setSideCollapsed((prev) => {
      const next = !prev;
      writeSideCollapsed(next);
      return next;
    });
  };

  // 초기 주소 해시 동기화 및 hashchange 구독
  useEffect(() => {
    const applyHash = (isInitial: boolean) => {
      if (!validateSession()) return;
      const currentAdminId = useAuthStore.getState().session?.ADMIN_ID;
      const tabs = useTabsStore.getState();
      const hashId = parseHashMenuId(window.location.hash);

      if (!hashId) {
        syncHashToTab(tabs.activeTab);
        return;
      }

      if (hashId === 'home') {
        if (tabs.activeTab !== 'home') {
          tabs.openTab('home');
        }
        return;
      }

      if (!isInitial && hashId === tabs.activeTab) {
        return;
      }

      const currentTree = getMenuTree();
      const entry = findMenuIn(currentTree, hashId);
      if (!entry) {
        tabs.openTab('home');
        getMessageApi().warning('없는 화면입니다.');
        return;
      }

      if (hashId !== tabs.activeTab || !tabs.openTabs.includes(hashId)) {
        const keepTopMenu = !hasTopMenuAccess(
          currentAdminId,
          entry.top.id,
          undefined,
          undefined,
          undefined,
          currentTree
        );
        tabs.openTab(hashId, { keepTopMenu });
      }
    };

    applyHash(true);

    const onHashChange = () => {
      applyHash(false);
    };

    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // 게시판이 삭제되어 메뉴 트리에서 빠지면 열려 있던 해당 brd_ 탭을 닫고 안내 (기획서 4.4절, T17)
  useEffect(() => {
    const currentBoardIds = new Set<string>(
      menuTree
        .flatMap((top) => top.groups.flatMap((g) => g.items))
        .filter((item) => item.id.startsWith('brd_'))
        .map((item) => item.id)
    );
    const prevBoardIds = prevBoardMenuIdsRef.current;
    prevBoardMenuIdsRef.current = currentBoardIds;

    const tabsState = useTabsStore.getState();
    const missingBoardTabs = tabsState.openTabs.filter(
      (tabId) => tabId.startsWith('brd_') && !currentBoardIds.has(tabId)
    );
    if (missingBoardTabs.length === 0) return;

    for (const tabId of missingBoardTabs) {
      tabsState.closeTab(tabId);
    }
    if (prevBoardIds !== null) {
      getMessageApi().info('삭제된 게시판의 탭을 닫았습니다.');
    }
  }, [menuTree]);

  // 현재 선택된 상단 메뉴에 접근 권한이 없으면 접근 가능한 첫 상단 메뉴로 보정
  useEffect(() => {
    if (!session?.ADMIN_ID) return;
    if (!hasTopMenuAccess(session.ADMIN_ID, selectedTopMenu, admins, roles, roleMenus, menuTree)) {
      const firstAccessible = menuTree.find((top) =>
        hasTopMenuAccess(session.ADMIN_ID, top.id, admins, roles, roleMenus, menuTree)
      );
      if (firstAccessible && firstAccessible.id !== selectedTopMenu) {
        setSelectedTopMenu(firstAccessible.id);
      }
    }
  }, [session?.ADMIN_ID, selectedTopMenu, admins, roles, roleMenus, menuTree, setSelectedTopMenu]);

  return (
    <div className="app-shell">
      <HeaderBar sideCollapsed={sideCollapsed} onToggleSide={handleToggleSide} />
      <div className="app-body">
        <SideMenu collapsed={sideCollapsed} />
        <main className="app-main">
          <TabBar />
        </main>
      </div>
      <footer className="app-footer">
        나우다 관리자 프로토타입 · 더미 데이터로 동작합니다
      </footer>
    </div>
  );
}
