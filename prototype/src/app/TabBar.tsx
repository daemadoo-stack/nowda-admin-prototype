import {
  CaretDownOutlined,
  CloseOutlined,
  HomeOutlined,
  LeftOutlined,
  RightOutlined,
} from '@ant-design/icons';
import { Breadcrumb, Button, Dropdown, Tabs, type MenuProps, type TabsProps } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import { HomePlaceholder } from '../pages/HomePlaceholder';
import { NoPermission } from '../pages/NoPermission';
import { useAuthStore } from './authStore';
import { findMenuIn, useMenuTree } from './menu';
import { hasTopMenuAccess, MenuContext, useMenuPerm } from './permission';
import { useTabsStore } from './tabsStore';
import { confirmUnsaved, validateSession } from './unsaved';

function TabPaneContent({ menuId }: { menuId: string }) {
  const perm = useMenuPerm(menuId);
  const menuTree = useMenuTree();
  const entry = findMenuIn(menuTree, menuId);

  if (!entry) {
    return null;
  }

  if (!perm.read) {
    return <NoPermission />;
  }

  const ScreenComponent = entry.item.component;
  return <ScreenComponent />;
}

function BreadcrumbBar() {
  const activeTab = useTabsStore((s) => s.activeTab);
  const crumbSuffix = useTabsStore((s) => s.crumbSuffixes[s.activeTab] ?? null);
  const openTab = useTabsStore((s) => s.openTab);
  const menuTree = useMenuTree();

  const handleGoHome = () => {
    if (!validateSession()) return;
    openTab('home');
  };

  const homeItem = {
    title: (
      <button type="button" className="crumb-home-btn" onClick={handleGoHome}>
        <HomeOutlined />
        <span>홈</span>
      </button>
    ),
  };

  if (activeTab === 'home') {
    return (
      <nav className="app-breadcrumb" aria-label="현재 위치">
        <Breadcrumb items={[homeItem]} />
      </nav>
    );
  }

  const entry = findMenuIn(menuTree, activeTab);
  if (!entry) {
    return (
      <nav className="app-breadcrumb" aria-label="현재 위치">
        <Breadcrumb items={[homeItem]} />
      </nav>
    );
  }

  const items = [
    homeItem,
    { title: entry.top.label },
    ...(!entry.group.leaf ? [{ title: entry.group.label }] : []),
    { title: entry.item.label },
    ...(crumbSuffix ? [{ title: crumbSuffix }] : []),
  ];

  return (
    <nav className="app-breadcrumb" aria-label="현재 위치">
      <Breadcrumb items={items} />
    </nav>
  );
}

export function TabBar() {
  const session = useAuthStore((s) => s.session);
  const menuTree = useMenuTree();
  const openTabs = useTabsStore((s) => s.openTabs);
  const activeTab = useTabsStore((s) => s.activeTab);
  const setActiveTab = useTabsStore((s) => s.setActiveTab);
  const closeTab = useTabsStore((s) => s.closeTab);
  const closeOtherTabs = useTabsStore((s) => s.closeOtherTabs);
  const closeAllTabs = useTabsStore((s) => s.closeAllTabs);

  const tabsContainerRef = useRef<HTMLDivElement>(null);
  const [isOverflowing, setIsOverflowing] = useState(false);

  const updateOverflow = useCallback(() => {
    const container = tabsContainerRef.current;
    if (!container) return;
    const wrap = container.querySelector<HTMLElement>('.ant-tabs-nav-wrap');
    const list = container.querySelector<HTMLElement>('.ant-tabs-nav-list');
    if (!wrap || !list) {
      setIsOverflowing(false);
      return;
    }
    setIsOverflowing(list.scrollWidth > wrap.clientWidth + 2);
  }, []);

  useEffect(() => {
    updateOverflow();
    const container = tabsContainerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => updateOverflow());
    observer.observe(container);
    const wrap = container.querySelector<HTMLElement>('.ant-tabs-nav-wrap');
    const list = container.querySelector<HTMLElement>('.ant-tabs-nav-list');
    if (wrap) observer.observe(wrap);
    if (list) observer.observe(list);
    return () => observer.disconnect();
  }, [openTabs.length, updateOverflow]);

  const scrollTabBar = (direction: 'left' | 'right') => {
    const wrap = tabsContainerRef.current?.querySelector<HTMLElement>('.ant-tabs-nav-wrap');
    if (!wrap) return;
    const delta = direction === 'left' ? -220 : 220;
    wrap.dispatchEvent(
      new WheelEvent('wheel', {
        deltaX: delta,
        deltaY: 0,
        bubbles: true,
        cancelable: true,
      })
    );
  };

  const handleCloseTab = async (targetKey: string) => {
    if (!validateSession()) return;
    if (targetKey === 'home') return;
    if (useTabsStore.getState().hasAnyDirty([targetKey])) {
      const ok = await confirmUnsaved('close');
      if (!ok) return;
    }
    closeTab(targetKey);
  };

  const handleCloseOther = async (targetKey: string) => {
    if (!validateSession()) return;
    const state = useTabsStore.getState();
    const closingIds = state.openTabs.filter((id) => id !== 'home' && id !== targetKey);
    if (closingIds.length > 0 && state.hasAnyDirty(closingIds)) {
      const ok = await confirmUnsaved('close');
      if (!ok) return;
    }
    closeOtherTabs(targetKey);
  };

  const handleCloseAll = async () => {
    if (!validateSession()) return;
    const state = useTabsStore.getState();
    const closingIds = state.openTabs.filter((id) => id !== 'home');
    if (closingIds.length > 0 && state.hasAnyDirty(closingIds)) {
      const ok = await confirmUnsaved('close');
      if (!ok) return;
    }
    closeAllTabs();
  };

  const handleTabChange = (key: string) => {
    if (!validateSession()) return;
    if (key === 'home') {
      setActiveTab('home');
      return;
    }
    const entry = findMenuIn(menuTree, key);
    const keepTopMenu = entry
      ? !hasTopMenuAccess(session?.ADMIN_ID, entry.top.id, undefined, undefined, undefined, menuTree)
      : true;
    setActiveTab(key, { keepTopMenu });
  };

  const handleEdit: TabsProps['onEdit'] = (targetKey, action) => {
    if (action === 'remove' && typeof targetKey === 'string') {
      void handleCloseTab(targetKey);
    }
  };

  const buildTabContextMenu = (targetTabId: string): MenuProps => ({
    items: [
      { key: 'closeOther', label: '다른 탭 닫기' },
      { key: 'closeAll', label: '전체 탭 닫기' },
    ],
    onClick: ({ key, domEvent }) => {
      domEvent.stopPropagation();
      if (key === 'closeOther') {
        void handleCloseOther(targetTabId);
      } else if (key === 'closeAll') {
        void handleCloseAll();
      }
    },
  });

  const tabItems: TabsProps['items'] = openTabs.map((tabId) => {
    if (tabId === 'home') {
      return {
        key: 'home',
        closable: false,
        label: (
          <Dropdown menu={buildTabContextMenu('home')} trigger={['contextMenu']}>
            <span className="tab-label-trigger">메인</span>
          </Dropdown>
        ),
        children: (
          <div className="app-content">
            <MenuContext.Provider value="home">
              <HomePlaceholder />
            </MenuContext.Provider>
          </div>
        ),
      };
    }

    const entry = findMenuIn(menuTree, tabId);
    const title = entry?.item.label ?? tabId;

    return {
      key: tabId,
      closable: true,
      closeIcon: <CloseOutlined aria-label="탭 닫기" />,
      label: (
        <Dropdown menu={buildTabContextMenu(tabId)} trigger={['contextMenu']}>
          <span className="tab-label-trigger">{title}</span>
        </Dropdown>
      ),
      children: (
        <div className="app-content">
          <MenuContext.Provider value={tabId}>
            <TabPaneContent menuId={tabId} />
          </MenuContext.Provider>
        </div>
      ),
    };
  });

  const tabToolsMenu: MenuProps = {
    items: [
      { key: 'closeOther', label: '다른 탭 닫기' },
      { key: 'closeAll', label: '전체 탭 닫기' },
    ],
    onClick: ({ key }) => {
      if (key === 'closeOther') {
        void handleCloseOther(activeTab);
      } else if (key === 'closeAll') {
        void handleCloseAll();
      }
    },
  };

  const tabBarExtra = (
    <div className="tab-bar-tools">
      {isOverflowing && (
        <>
          <Button
            size="small"
            icon={<LeftOutlined />}
            aria-label="탭 왼쪽 이동"
            onClick={() => scrollTabBar('left')}
          />
          <Button
            size="small"
            icon={<RightOutlined />}
            aria-label="탭 오른쪽 이동"
            onClick={() => scrollTabBar('right')}
          />
        </>
      )}
      <Dropdown menu={tabToolsMenu} trigger={['click']} placement="bottomRight">
        <Button size="small" className="tab-tools-btn">
          <span>탭</span>
          <CaretDownOutlined />
        </Button>
      </Dropdown>
    </div>
  );

  return (
    <div className="app-tabs-wrap" ref={tabsContainerRef}>
      <Tabs
        type="editable-card"
        hideAdd
        size="small"
        activeKey={activeTab}
        items={tabItems}
        onChange={handleTabChange}
        onEdit={handleEdit}
        locale={{ removeAriaLabel: '탭 닫기', dropdownAriaLabel: '탭 더보기' }}
        destroyOnHidden={false}
        tabBarExtraContent={tabBarExtra}
        className="app-tabs"
        renderTabBar={(props, DefaultTabBar) => (
          <>
            <DefaultTabBar {...props} className="app-tabs-nav" />
            <BreadcrumbBar />
          </>
        )}
      />
    </div>
  );
}
