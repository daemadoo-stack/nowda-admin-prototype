import { createContext, useContext } from 'react';
import { useDb } from '../data/db';
import type { NwdAdmin, NwdRole, NwdRoleMenu } from '../data/types';
import { useAuthStore } from './authStore';
import {
  buildMenuTree,
  findMenuIn,
  getAllMenus,
  getMenuTree,
  useMenuTree,
  type MenuItem,
  type TopMenu,
  type TopMenuId,
} from './menu';

export type ScreenPerm = {
  read: boolean;
  update: boolean;
  download: boolean;
};

export const MenuContext = createContext<string>('home');

function computePerm(
  adminId: string | null | undefined,
  menuId: string,
  admins: NwdAdmin[],
  roles: NwdRole[],
  roleMenus: NwdRoleMenu[],
  tree: readonly TopMenu[]
): ScreenPerm {
  if (!adminId) return { read: false, update: false, download: false };
  const admin = admins.find((a) => a.ADMIN_ID === adminId && a.USEYN === 'y');
  if (!admin) return { read: false, update: false, download: false };

  const role = roles.find((r) => r.ROLE_ID === admin.ROLE_ID && r.USEYN === 'y');
  if (!role) return { read: false, update: false, download: false };

  const entry = findMenuIn(tree, menuId);
  if (!entry) return { read: false, update: false, download: false };

  if (role.SYSTEM_YN === 'y') {
    return {
      read: true,
      update: entry.item.caps.update,
      download: entry.item.caps.download,
    };
  }

  const rm = roleMenus.find((row) => row.ROLE_ID === role.ROLE_ID && row.MENU_ID === menuId);
  if (!rm) return { read: false, update: false, download: false };

  const read = rm.READ_YN === 'y';
  return {
    read,
    update: read && entry.item.caps.update && rm.UPDATE_YN === 'y',
    download: read && entry.item.caps.download && rm.DOWNLOAD_YN === 'y',
  };
}

/** 비반응형 권한 조회 (이벤트 핸들러·로그인 직후 등에 사용) */
export function getPerm(adminId: string | null | undefined, menuId: string): ScreenPerm {
  const { NWD_ADMIN, NWD_ROLE, NWD_ROLE_MENU, NWD_BOARD } = useDb.getState().tables;
  const tree = buildMenuTree(NWD_BOARD);
  return computePerm(adminId, menuId, NWD_ADMIN, NWD_ROLE, NWD_ROLE_MENU, tree);
}

/** 특정 상단 메뉴에 조회 가능한 화면이 하나라도 있는지 확인 */
export function hasTopMenuAccess(
  adminId: string | null | undefined,
  topMenuId: TopMenuId,
  admins?: NwdAdmin[],
  roles?: NwdRole[],
  roleMenus?: NwdRoleMenu[],
  tree?: readonly TopMenu[]
): boolean {
  const tables = useDb.getState().tables;
  const resolvedTree = tree ?? buildMenuTree(tables.NWD_BOARD);
  const top = resolvedTree.find((t) => t.id === topMenuId);
  if (!top) return false;
  const a = admins ?? tables.NWD_ADMIN;
  const r = roles ?? tables.NWD_ROLE;
  const rm = roleMenus ?? tables.NWD_ROLE_MENU;
  return top.groups.some((g) =>
    g.items.some((item) => computePerm(adminId, item.id, a, r, rm, resolvedTree).read)
  );
}

/** 특정 메뉴의 권한을 반응형으로 구독 */
export function useMenuPerm(menuId: string): { menuId: string } & ScreenPerm {
  const adminId = useAuthStore((s) => s.session?.ADMIN_ID);
  const admins = useDb((s) => s.tables.NWD_ADMIN);
  const roles = useDb((s) => s.tables.NWD_ROLE);
  const roleMenus = useDb((s) => s.tables.NWD_ROLE_MENU);
  const tree = useMenuTree();
  const perm = computePerm(adminId, menuId, admins, roles, roleMenus, tree);
  return { menuId, ...perm };
}

/** 현재 탭(MenuContext)의 권한을 반응형으로 구독 */
export function usePerm(): { menuId: string } & ScreenPerm {
  const menuId = useContext(MenuContext);
  return useMenuPerm(menuId);
}

// ───────── 권한 표(SYS-04)·요약(SYS-02·SYS-03) 계산 도우미 ─────────

export type RolePermMap = Record<string, ScreenPerm>;
export type PermColumn = 'read' | 'update' | 'download';

/** 모든 메뉴의 권한을 끈 초기 맵 (신규 권한 기본값) */
export function createEmptyPermMap(menus: readonly MenuItem[] = getAllMenus()): RolePermMap {
  const map: RolePermMap = {};
  for (const menu of menus) {
    map[menu.id] = { read: false, update: false, download: false };
  }
  return map;
}

/** 시스템 권한(최고관리자) 표시용 전체 허용 맵 */
export function createFullPermMap(menus: readonly MenuItem[] = getAllMenus()): RolePermMap {
  const map: RolePermMap = {};
  for (const menu of menus) {
    map[menu.id] = {
      read: true,
      update: menu.caps.update,
      download: menu.caps.download,
    };
  }
  return map;
}

/** NWD_ROLE + NWD_ROLE_MENU에서 화면별 권한 맵 생성 */
export function buildPermMapFromRole(
  role: NwdRole | null | undefined,
  roleMenus: NwdRoleMenu[],
  menus: readonly MenuItem[] = getAllMenus()
): RolePermMap {
  if (!role) return createEmptyPermMap(menus);
  if (role.SYSTEM_YN === 'y') return createFullPermMap(menus);

  const rowMap = new Map<string, NwdRoleMenu>();
  for (const row of roleMenus) {
    if (row.ROLE_ID === role.ROLE_ID) {
      rowMap.set(row.MENU_ID, row);
    }
  }

  const map: RolePermMap = {};
  for (const menu of menus) {
    const rm = rowMap.get(menu.id);
    const read = rm?.READ_YN === 'y';
    map[menu.id] = {
      read,
      update: read && menu.caps.update && rm?.UPDATE_YN === 'y',
      download: read && menu.caps.download && rm?.DOWNLOAD_YN === 'y',
    };
  }
  return map;
}

/** 권한 요약(조회 가능 화면 수·개인정보 화면 포함 여부) 계산 */
export function summarizeRolePerms(
  role: NwdRole | null | undefined,
  roleMenus: NwdRoleMenu[],
  menus: readonly MenuItem[] = getAllMenus()
): { isSystem: boolean; readableCount: number; hasPrivacy: boolean } {
  if (!role) {
    return { isSystem: false, readableCount: 0, hasPrivacy: false };
  }
  if (role.SYSTEM_YN === 'y') {
    return {
      isSystem: true,
      readableCount: menus.length,
      hasPrivacy: menus.some((m) => Boolean(m.privacy)),
    };
  }

  const permMap = buildPermMapFromRole(role, roleMenus, menus);
  let readableCount = 0;
  let hasPrivacy = false;
  for (const menu of menus) {
    if (permMap[menu.id]?.read) {
      readableCount += 1;
      if (menu.privacy) {
        hasPrivacy = true;
      }
    }
  }
  return { isSystem: false, readableCount, hasPrivacy };
}

/** 개별 칸 토글 (D-11: 수정·다운로드 켜면 조회 켜짐, 조회 끄면 수정·다운로드 꺼짐) */
export function toggleCellPerm(
  map: RolePermMap,
  menu: MenuItem,
  col: PermColumn,
  checked: boolean
): RolePermMap {
  const prev = map[menu.id] ?? { read: false, update: false, download: false };
  let nextCell: ScreenPerm = prev;

  if (col === 'read') {
    nextCell = checked
      ? { ...prev, read: true }
      : { read: false, update: false, download: false };
  } else if (col === 'update') {
    if (!menu.caps.update) return map;
    nextCell = checked ? { ...prev, read: true, update: true } : { ...prev, update: false };
  } else if (col === 'download') {
    if (!menu.caps.download) return map;
    nextCell = checked ? { ...prev, read: true, download: true } : { ...prev, download: false };
  }

  return {
    ...map,
    [menu.id]: nextCell,
  };
}

/** 열 '전체' 토글 (가능한 모든 칸에 규칙 적용) */
export function toggleColumnPerm(
  map: RolePermMap,
  col: PermColumn,
  checked: boolean,
  menus: readonly MenuItem[] = getAllMenus()
): RolePermMap {
  let next = map;
  for (const menu of menus) {
    if (col === 'read' || menu.caps[col]) {
      next = toggleCellPerm(next, menu, col, checked);
    }
  }
  return next;
}

/** 상단 메뉴 구분 행 '전체' 토글 */
export function toggleTopMenuPerm(
  map: RolePermMap,
  topMenuId: TopMenuId,
  checked: boolean,
  tree: readonly TopMenu[] = getMenuTree()
): RolePermMap {
  const top = tree.find((t) => t.id === topMenuId);
  if (!top) return map;

  const next: RolePermMap = { ...map };
  for (const group of top.groups) {
    for (const menu of group.items) {
      next[menu.id] = checked
        ? {
            read: true,
            update: menu.caps.update,
            download: menu.caps.download,
          }
        : { read: false, update: false, download: false };
    }
  }
  return next;
}

/** 열 '전체' 체크 상태 계산 (checked / indeterminate — Q-SYS-07) */
export function getColumnCheckState(
  map: RolePermMap,
  col: PermColumn,
  menus: readonly MenuItem[] = getAllMenus()
): { checked: boolean; indeterminate: boolean } {
  let total = 0;
  let on = 0;
  for (const menu of menus) {
    if (col !== 'read' && !menu.caps[col]) continue;
    total += 1;
    if (map[menu.id]?.[col]) on += 1;
  }
  return {
    checked: total > 0 && on === total,
    indeterminate: on > 0 && on < total,
  };
}

/** 상단 메뉴 행 '전체' 체크 상태 계산 (checked / indeterminate — Q-SYS-07) */
export function getTopMenuCheckState(
  map: RolePermMap,
  topMenuId: TopMenuId,
  tree: readonly TopMenu[] = getMenuTree()
): { checked: boolean; indeterminate: boolean } {
  const top = tree.find((t) => t.id === topMenuId);
  if (!top) return { checked: false, indeterminate: false };

  let total = 0;
  let on = 0;
  for (const group of top.groups) {
    for (const menu of group.items) {
      const cell = map[menu.id];
      total += 1;
      if (cell?.read) on += 1;
      if (menu.caps.update) {
        total += 1;
        if (cell?.update) on += 1;
      }
      if (menu.caps.download) {
        total += 1;
        if (cell?.download) on += 1;
      }
    }
  }
  return {
    checked: total > 0 && on === total,
    indeterminate: on > 0 && on < total,
  };
}

/** 두 권한 맵이 동일한지 비교 (저장하지 않은 입력 감지용) */
export function isPermMapEqual(
  a: RolePermMap,
  b: RolePermMap,
  menus: readonly MenuItem[] = getAllMenus()
): boolean {
  for (const menu of menus) {
    const ca = a[menu.id];
    const cb = b[menu.id];
    if (
      Boolean(ca?.read) !== Boolean(cb?.read) ||
      Boolean(ca?.update) !== Boolean(cb?.update) ||
      Boolean(ca?.download) !== Boolean(cb?.download)
    ) {
      return false;
    }
  }
  return true;
}

/** 권한 정렬 (SUPER 먼저, 그다음 CREATED 오름차순 — SYS-03·권한 선택지 공통) */
export function sortRoles(roles: NwdRole[]): NwdRole[] {
  return roles
    .map((role, index) => ({ role, index }))
    .sort((a, b) => {
      const sysDiff = (a.role.SYSTEM_YN === 'y' ? 0 : 1) - (b.role.SYSTEM_YN === 'y' ? 0 : 1);
      if (sysDiff !== 0) return sysDiff;
      const createdDiff = a.role.CREATED.localeCompare(b.role.CREATED);
      if (createdDiff !== 0) return createdDiff;
      return a.index - b.index;
    })
    .map((x) => x.role);
}
