import { createContext, useContext } from 'react';
import { useDb } from '../data/db';
import type { NwdAdmin, NwdRole, NwdRoleMenu } from '../data/types';
import { useAuthStore } from './authStore';
import { findMenu, MENU_TREE, type TopMenuId } from './menu';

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
  roleMenus: NwdRoleMenu[]
): ScreenPerm {
  if (!adminId) return { read: false, update: false, download: false };
  const admin = admins.find((a) => a.ADMIN_ID === adminId && a.USEYN === 'y');
  if (!admin) return { read: false, update: false, download: false };

  const role = roles.find((r) => r.ROLE_ID === admin.ROLE_ID && r.USEYN === 'y');
  if (!role) return { read: false, update: false, download: false };

  const entry = findMenu(menuId);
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
  const { NWD_ADMIN, NWD_ROLE, NWD_ROLE_MENU } = useDb.getState().tables;
  return computePerm(adminId, menuId, NWD_ADMIN, NWD_ROLE, NWD_ROLE_MENU);
}

/** 특정 상단 메뉴에 조회 가능한 화면이 하나라도 있는지 확인 */
export function hasTopMenuAccess(
  adminId: string | null | undefined,
  topMenuId: TopMenuId,
  admins?: NwdAdmin[],
  roles?: NwdRole[],
  roleMenus?: NwdRoleMenu[]
): boolean {
  const top = MENU_TREE.find((t) => t.id === topMenuId);
  if (!top) return false;
  const tables = useDb.getState().tables;
  const a = admins ?? tables.NWD_ADMIN;
  const r = roles ?? tables.NWD_ROLE;
  const rm = roleMenus ?? tables.NWD_ROLE_MENU;
  return top.groups.some((g) => g.items.some((item) => computePerm(adminId, item.id, a, r, rm).read));
}

/** 특정 메뉴의 권한을 반응형으로 구독 */
export function useMenuPerm(menuId: string): { menuId: string } & ScreenPerm {
  const adminId = useAuthStore((s) => s.session?.ADMIN_ID);
  const admins = useDb((s) => s.tables.NWD_ADMIN);
  const roles = useDb((s) => s.tables.NWD_ROLE);
  const roleMenus = useDb((s) => s.tables.NWD_ROLE_MENU);
  const perm = computePerm(adminId, menuId, admins, roles, roleMenus);
  return { menuId, ...perm };
}

/** 현재 탭(MenuContext)의 권한을 반응형으로 구독 */
export function usePerm(): { menuId: string } & ScreenPerm {
  const menuId = useContext(MenuContext);
  return useMenuPerm(menuId);
}
