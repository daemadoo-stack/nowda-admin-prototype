import { useContext, useEffect } from 'react';
import { create } from 'zustand';
import { registerOnDbReset } from '../data/db';
import { findMenuIn, getMenuTree, type TopMenuId } from './menu';
import { MenuContext } from './permission';

export const TABS_STORAGE_KEY = 'nowda-admin-tabs';

export type CrumbSuffix = '등록' | '수정' | '로그' | '보기' | null;

type PersistedTabs = {
  openTabs: string[];
  activeTab: string;
  selectedTopMenu: TopMenuId;
};

function readStoredTabs(): PersistedTabs {
  const fallback: PersistedTabs = {
    openTabs: ['home'],
    activeTab: 'home',
    selectedTopMenu: 'nowda',
  };
  try {
    const raw = window.sessionStorage.getItem(TABS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedTabs>;
    const rawOpen = Array.isArray(parsed.openTabs)
      ? parsed.openTabs.filter((id): id is string => typeof id === 'string')
      : ['home'];
    const openTabs = ['home', ...rawOpen.filter((id) => id !== 'home')];
    const deduped = Array.from(new Set(openTabs));
    const activeTab =
      typeof parsed.activeTab === 'string' && deduped.includes(parsed.activeTab)
        ? parsed.activeTab
        : 'home';
    const selectedTopMenu: TopMenuId =
      parsed.selectedTopMenu === 'system' ? 'system' : 'nowda';
    return { openTabs: deduped, activeTab, selectedTopMenu };
  } catch {
    return fallback;
  }
}

function writeStoredTabs(data: PersistedTabs): void {
  try {
    window.sessionStorage.setItem(TABS_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

function removeStoredTabs(): void {
  try {
    window.sessionStorage.removeItem(TABS_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function parseHashMenuId(hash: string): string | null {
  if (!hash) return null;
  const cleaned = hash.replace(/^#\/?/, '').trim();
  return cleaned || null;
}

export function syncHashToTab(tabId: string): void {
  const target = `#/${tabId}`;
  if (window.location.hash !== target) {
    window.location.hash = target;
  }
}

type TabsStoreState = {
  openTabs: string[];
  activeTab: string;
  selectedTopMenu: TopMenuId;
  dirtyTabs: Record<string, boolean>;
  crumbSuffixes: Record<string, CrumbSuffix>;

  openTab: (menuId: string, options?: { keepTopMenu?: boolean }) => void;
  setActiveTab: (menuId: string, options?: { keepTopMenu?: boolean }) => void;
  setSelectedTopMenu: (topId: TopMenuId) => void;
  closeTab: (menuId: string) => void;
  closeOtherTabs: (targetTabId: string) => void;
  closeAllTabs: () => void;
  setDirty: (menuId: string, dirty: boolean) => void;
  setCrumbSuffix: (menuId: string, suffix: CrumbSuffix) => void;
  hasAnyDirty: (tabIds?: string[]) => boolean;
  resetTabs: (options?: { syncHash?: boolean; topMenu?: TopMenuId }) => void;
  clearForLogout: () => void;
};

const initial = readStoredTabs();

export const useTabsStore = create<TabsStoreState>((set, get) => ({
  openTabs: initial.openTabs,
  activeTab: initial.activeTab,
  selectedTopMenu: initial.selectedTopMenu,
  dirtyTabs: {},
  crumbSuffixes: {},

  openTab: (menuId, options) => {
    if (menuId === 'home') {
      const next: PersistedTabs = {
        openTabs: get().openTabs,
        activeTab: 'home',
        selectedTopMenu: get().selectedTopMenu,
      };
      writeStoredTabs(next);
      set({ activeTab: 'home' });
      syncHashToTab('home');
      return;
    }

    const entry = findMenuIn(getMenuTree(), menuId);
    if (!entry) return;

    const current = get();
    const openTabs = current.openTabs.includes(menuId)
      ? current.openTabs
      : [...current.openTabs, menuId];
    const selectedTopMenu = options?.keepTopMenu ? current.selectedTopMenu : entry.top.id;

    writeStoredTabs({ openTabs, activeTab: menuId, selectedTopMenu });
    set({ openTabs, activeTab: menuId, selectedTopMenu });
    syncHashToTab(menuId);
  },

  setActiveTab: (menuId, options) => {
    const current = get();
    if (!current.openTabs.includes(menuId)) return;
    let selectedTopMenu = current.selectedTopMenu;
    if (menuId !== 'home' && !options?.keepTopMenu) {
      const entry = findMenuIn(getMenuTree(), menuId);
      if (entry) selectedTopMenu = entry.top.id;
    }
    writeStoredTabs({ openTabs: current.openTabs, activeTab: menuId, selectedTopMenu });
    set({ activeTab: menuId, selectedTopMenu });
    syncHashToTab(menuId);
  },

  setSelectedTopMenu: (topId) => {
    const current = get();
    writeStoredTabs({
      openTabs: current.openTabs,
      activeTab: current.activeTab,
      selectedTopMenu: topId,
    });
    set({ selectedTopMenu: topId });
  },

  closeTab: (menuId) => {
    if (menuId === 'home') return;
    const current = get();
    const idx = current.openTabs.indexOf(menuId);
    if (idx === -1) return;

    const nextOpenTabs = current.openTabs.filter((id) => id !== menuId);
    const nextDirty = { ...current.dirtyTabs };
    delete nextDirty[menuId];
    const nextSuffixes = { ...current.crumbSuffixes };
    delete nextSuffixes[menuId];

    let nextActive = current.activeTab;
    let nextTop = current.selectedTopMenu;
    if (current.activeTab === menuId) {
      nextActive = nextOpenTabs[Math.max(0, idx - 1)] ?? 'home';
      if (nextActive !== 'home') {
        const entry = findMenuIn(getMenuTree(), nextActive);
        if (entry) nextTop = entry.top.id;
      }
    }

    writeStoredTabs({ openTabs: nextOpenTabs, activeTab: nextActive, selectedTopMenu: nextTop });
    set({
      openTabs: nextOpenTabs,
      activeTab: nextActive,
      selectedTopMenu: nextTop,
      dirtyTabs: nextDirty,
      crumbSuffixes: nextSuffixes,
    });
    if (current.activeTab === menuId) {
      syncHashToTab(nextActive);
    }
  },

  closeOtherTabs: (targetTabId) => {
    const current = get();
    const keepTarget = current.openTabs.includes(targetTabId) ? targetTabId : 'home';
    const nextOpenTabs = keepTarget === 'home' ? ['home'] : ['home', keepTarget];

    const nextDirty: Record<string, boolean> = {};
    const nextSuffixes: Record<string, CrumbSuffix> = {};
    for (const id of nextOpenTabs) {
      if (current.dirtyTabs[id]) nextDirty[id] = true;
      if (current.crumbSuffixes[id]) nextSuffixes[id] = current.crumbSuffixes[id];
    }

    let nextTop = current.selectedTopMenu;
    if (keepTarget !== 'home') {
      const entry = findMenuIn(getMenuTree(), keepTarget);
      if (entry) nextTop = entry.top.id;
    }

    writeStoredTabs({ openTabs: nextOpenTabs, activeTab: keepTarget, selectedTopMenu: nextTop });
    set({
      openTabs: nextOpenTabs,
      activeTab: keepTarget,
      selectedTopMenu: nextTop,
      dirtyTabs: nextDirty,
      crumbSuffixes: nextSuffixes,
    });
    syncHashToTab(keepTarget);
  },

  closeAllTabs: () => {
    const current = get();
    const nextOpenTabs = ['home'];
    writeStoredTabs({
      openTabs: nextOpenTabs,
      activeTab: 'home',
      selectedTopMenu: current.selectedTopMenu,
    });
    set({
      openTabs: nextOpenTabs,
      activeTab: 'home',
      dirtyTabs: {},
      crumbSuffixes: {},
    });
    syncHashToTab('home');
  },

  setDirty: (menuId, dirty) => {
    set((state) => {
      if (Boolean(state.dirtyTabs[menuId]) === dirty) return state;
      const next = { ...state.dirtyTabs };
      if (dirty) {
        next[menuId] = true;
      } else {
        delete next[menuId];
      }
      return { dirtyTabs: next };
    });
  },

  setCrumbSuffix: (menuId, suffix) => {
    set((state) => {
      if ((state.crumbSuffixes[menuId] ?? null) === suffix) return state;
      const next = { ...state.crumbSuffixes };
      if (suffix) {
        next[menuId] = suffix;
      } else {
        delete next[menuId];
      }
      return { crumbSuffixes: next };
    });
  },

  hasAnyDirty: (tabIds) => {
    const { dirtyTabs, openTabs } = get();
    const targets = tabIds ?? openTabs;
    return targets.some((id) => Boolean(dirtyTabs[id]));
  },

  resetTabs: (options) => {
    const topMenu = options?.topMenu ?? 'nowda';
    removeStoredTabs();
    set({
      openTabs: ['home'],
      activeTab: 'home',
      selectedTopMenu: topMenu,
      dirtyTabs: {},
      crumbSuffixes: {},
    });
    if (options?.syncHash !== false) {
      syncHashToTab('home');
    }
  },

  clearForLogout: () => {
    removeStoredTabs();
    set({
      openTabs: ['home'],
      activeTab: 'home',
      selectedTopMenu: 'nowda',
      dirtyTabs: {},
      crumbSuffixes: {},
    });
    const cleanUrl = `${window.location.pathname}${window.location.search}`;
    window.history.replaceState(null, '', cleanUrl);
  },
}));

// resetAll() 호출 시 열린 탭을 '메인'만 남도록 초기화
registerOnDbReset(() => {
  const hasSession = Boolean(window.sessionStorage.getItem('nowda-admin-session'));
  useTabsStore.getState().resetTabs({ syncHash: hasSession });
});

/**
 * 현재 탭(MenuContext)의 브레드크럼 끝 글자를 설정 (Q-CMN-11)
 * 목록으로 돌아오면 null, 언마운트 시 자동으로 null
 */
export function useCrumbSuffix(text: CrumbSuffix): void {
  const menuId = useContext(MenuContext);
  const setCrumbSuffix = useTabsStore((s) => s.setCrumbSuffix);

  useEffect(() => {
    setCrumbSuffix(menuId, text);
    return () => {
      setCrumbSuffix(menuId, null);
    };
  }, [menuId, text, setCrumbSuffix]);
}
