import { LockOutlined } from '@ant-design/icons';
import { Menu, Tag, type MenuProps } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { useDb } from '../data/db';
import { useAuthStore } from './authStore';
import { findMenuIn, getMenuTree, useMenuTree, type MenuItem } from './menu';
import { getPerm } from './permission';
import { useTabsStore } from './tabsStore';
import { validateSession } from './unsaved';

export type SideMenuProps = {
  collapsed: boolean;
};

function renderMenuLabel(item: MenuItem) {
  if (!item.privacy) {
    return <span className="nav-item-text">{item.label}</span>;
  }
  return (
    <span className="nav-item-privacy">
      <span className="nav-item-text">{item.label}</span>
      <span className="nav-privacy-badges">
        <LockOutlined className="nav-lock-icon" aria-label="자물쇠" />
        <Tag className="nav-privacy-tag">내부망</Tag>
      </span>
    </span>
  );
}

export function SideMenu({ collapsed }: SideMenuProps) {
  const session = useAuthStore((s) => s.session);
  // 권한 변경 즉시 반영을 위해 권한 관련 테이블 및 동적 메뉴 트리 구독
  const admins = useDb((s) => s.tables.NWD_ADMIN);
  const roles = useDb((s) => s.tables.NWD_ROLE);
  const roleMenus = useDb((s) => s.tables.NWD_ROLE_MENU);
  const menuTree = useMenuTree();

  const selectedTopMenu = useTabsStore((s) => s.selectedTopMenu);
  const activeTab = useTabsStore((s) => s.activeTab);
  const openTab = useTabsStore((s) => s.openTab);

  const [openKeys, setOpenKeys] = useState<string[]>(() => {
    if (activeTab && activeTab !== 'home') {
      const entry = findMenuIn(getMenuTree(), activeTab);
      if (entry && !entry.group.leaf) {
        return [entry.group.id];
      }
    }
    return [];
  });

  // 활성 탭이 바뀌면 해당 메뉴의 그룹을 자동으로 펼침 (기존에 직접 펼친 그룹은 유지 — Q-CMN-08)
  useEffect(() => {
    if (!activeTab || activeTab === 'home') return;
    const entry = findMenuIn(menuTree, activeTab);
    if (!entry || entry.group.leaf) return;
    setOpenKeys((prev) => (prev.includes(entry.group.id) ? prev : [...prev, entry.group.id]));
  }, [activeTab, menuTree]);

  const { menuItems, visibleItemIds } = useMemo(() => {
    const top = menuTree.find((t) => t.id === selectedTopMenu);
    if (!top) return { menuItems: [] as MenuProps['items'], visibleItemIds: new Set<string>() };

    const items: NonNullable<MenuProps['items']> = [];
    const ids = new Set<string>();

    for (const group of top.groups) {
      const visibleChildren = group.items.filter(
        (item) => getPerm(session?.ADMIN_ID, item.id).read
      );
      if (visibleChildren.length === 0) continue;

      if (group.leaf) {
        const leafItem = visibleChildren[0];
        ids.add(leafItem.id);
        items.push({
          key: leafItem.id,
          label: renderMenuLabel(leafItem),
        });
      } else {
        for (const child of visibleChildren) {
          ids.add(child.id);
        }
        items.push({
          key: group.id,
          label: group.label,
          children: visibleChildren.map((child) => ({
            key: child.id,
            label: renderMenuLabel(child),
          })),
        });
      }
    }

    return { menuItems: items, visibleItemIds: ids };
  }, [menuTree, selectedTopMenu, session?.ADMIN_ID, admins, roles, roleMenus]);

  if (collapsed) {
    return null;
  }

  const selectedKeys =
    activeTab !== 'home' && visibleItemIds.has(activeTab) ? [activeTab] : [];

  const handleClick: MenuProps['onClick'] = ({ key }) => {
    if (!validateSession()) return;
    openTab(key);
  };

  return (
    <aside className="app-side" aria-label="좌측 메뉴">
      <div className="side-title">NAVIGATION</div>
      <Menu
        mode="inline"
        selectedKeys={selectedKeys}
        openKeys={openKeys}
        onOpenChange={(keys) => setOpenKeys(keys)}
        items={menuItems}
        onClick={handleClick}
        className="side-menu"
      />
    </aside>
  );
}
