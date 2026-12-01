import { CaretDownOutlined, MenuOutlined } from '@ant-design/icons';
import { Button, Dropdown, Menu, Tag, type MenuProps } from 'antd';
import { useDb } from '../data/db';
import { fmtDateTime } from '../lib/format';
import { useAuthStore } from './authStore';
import { useMenuTree, type TopMenuId } from './menu';
import { hasTopMenuAccess, useMenuPerm } from './permission';
import { useTabsStore } from './tabsStore';
import {
  confirmUnsaved,
  getMessageApi,
  getModalApi,
  validateSession,
} from './unsaved';

export type HeaderBarProps = {
  sideCollapsed: boolean;
  onToggleSide: () => void;
};

export function HeaderBar({ sideCollapsed, onToggleSide }: HeaderBarProps) {
  const session = useAuthStore((s) => s.session);
  const admins = useDb((s) => s.tables.NWD_ADMIN);
  const roles = useDb((s) => s.tables.NWD_ROLE);
  const roleMenus = useDb((s) => s.tables.NWD_ROLE_MENU);
  const menuTree = useMenuTree();

  const selectedTopMenu = useTabsStore((s) => s.selectedTopMenu);
  const setSelectedTopMenu = useTabsStore((s) => s.setSelectedTopMenu);
  const openTab = useTabsStore((s) => s.openTab);

  const dummyDataPerm = useMenuPerm('dummyData');

  const admin = admins.find((a) => a.ADMIN_ID === session?.ADMIN_ID);
  const role = roles.find((r) => r.ROLE_ID === admin?.ROLE_ID);

  const visibleTopMenus = menuTree.filter((top) =>
    hasTopMenuAccess(session?.ADMIN_ID, top.id, admins, roles, roleMenus, menuTree)
  );

  const topMenuItems: MenuProps['items'] = visibleTopMenus.map((top) => ({
    key: top.id,
    label: top.label,
  }));

  const handleLogoClick = () => {
    if (!validateSession()) return;
    openTab('home');
  };

  const handleTopMenuClick: MenuProps['onClick'] = ({ key }) => {
    if (!validateSession()) return;
    setSelectedTopMenu(key as TopMenuId);
  };

  const handleResetDummy = async () => {
    if (useTabsStore.getState().hasAnyDirty()) {
      const proceed = await confirmUnsaved('close');
      if (!proceed) return;
    }

    getModalApi().confirm({
      title: null,
      icon: null,
      content:
        '모든 변경 내용과 업로드 파일이 지워지고 처음 더미 데이터로 돌아갑니다. 초기화할까요?',
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: async () => {
        await useDb.getState().resetAll();
        getMessageApi().success('더미 데이터를 초기화했습니다.');
      },
    });
  };

  const handleLogout = async () => {
    if (useTabsStore.getState().hasAnyDirty()) {
      const proceed = await confirmUnsaved('close');
      if (!proceed) return;
    }
    useAuthStore.getState().clearSession();
    useTabsStore.getState().clearForLogout();
  };

  const userDropdownItems: MenuProps['items'] = [
    {
      key: 'prevLogin',
      label: (
        <span className="header-prev-login">
          직전 로그인 {fmtDateTime(session?.PREV_LOGIN_AT)}
        </span>
      ),
      disabled: true,
    },
    { type: 'divider' },
    ...(dummyDataPerm.update
      ? [
          {
            key: 'resetDummy',
            label: '더미 데이터 초기화',
          },
        ]
      : []),
    {
      key: 'logout',
      label: '로그아웃',
    },
  ];

  const handleUserMenuClick: MenuProps['onClick'] = ({ key }) => {
    if (key === 'resetDummy') {
      void handleResetDummy();
    } else if (key === 'logout') {
      void handleLogout();
    }
  };

  const userLabel = `${admin?.ADMIN_NAME ?? session?.ADMIN_ID ?? ''}(${role?.ROLE_NAME ?? '-'})`;

  return (
    <header className="app-header">
      <div className="header-left">
        <Button
          type="text"
          icon={<MenuOutlined />}
          aria-label="메뉴 접기"
          aria-expanded={!sideCollapsed}
          onClick={onToggleSide}
          className="header-toggle-btn"
        />

        <button type="button" className="header-logo" onClick={handleLogoClick}>
          <span className="header-logo-brand">NOWDA</span>
          <span className="header-logo-sub">나우다 관리자</span>
        </button>

        <Menu
          mode="horizontal"
          selectedKeys={[selectedTopMenu]}
          items={topMenuItems}
          onClick={handleTopMenuClick}
          className="header-top-menu"
          disabledOverflow
        />
      </div>

      <div className="header-right">
        <Tag className="header-env-tag">내부망 · 프로토타입</Tag>

        <Dropdown
          menu={{ items: userDropdownItems, onClick: handleUserMenuClick }}
          trigger={['click']}
          placement="bottomRight"
        >
          <Button type="text" className="header-user-btn">
            <span>{userLabel}</span>
            <CaretDownOutlined className="header-user-caret" />
          </Button>
        </Dropdown>
      </div>
    </header>
  );
}
