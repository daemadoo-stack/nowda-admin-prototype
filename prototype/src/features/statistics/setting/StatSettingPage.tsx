import { Tabs } from 'antd';
import type { TabsProps } from 'antd';
import { useCallback, useMemo, useRef, useState } from 'react';
import { confirmUnsaved, useUnsavedGuard } from '../../../app/unsaved';
import { PagePanel } from '../../../components/PagePanel';
import { PartnerAttrTab } from './PartnerAttrTab';
import { ProgramTab } from './ProgramTab';
import { Step2Tab } from './Step2Tab';

type StatSettingTabKey = 'partner' | 'program' | 'step2';

/**
 * STA-02 통계 기준 설정 (기획서 6.22.3절, sta.html STA-02, T42)
 * - 안내 한 줄 + 탭 3개(제휴처 통계 속성 · 특화프로그램 · 2단계 기준)
 * - 탭 전환 시 저장하지 않은 입력이 있으면 confirmUnsaved('move')로 확인
 * - 탭 닫기·로그아웃·초기화는 useUnsavedGuard 규칙 따름
 */
export function StatSettingPage() {
  const [activeTab, setActiveTab] = useState<StatSettingTabKey>('partner');
  const [activeDirty, setActiveDirty] = useState<boolean>(false);
  const switchingRef = useRef<boolean>(false);

  useUnsavedGuard(activeDirty);

  const handleDirtyChange = useCallback((dirty: boolean) => {
    setActiveDirty(dirty);
  }, []);

  const handleTabChange = useCallback(
    async (nextKey: string) => {
      const target = nextKey as StatSettingTabKey;
      if (target === activeTab || switchingRef.current) return;

      if (activeDirty) {
        switchingRef.current = true;
        try {
          const ok = await confirmUnsaved('move');
          if (!ok) return;
        } finally {
          switchingRef.current = false;
        }
      }

      setActiveDirty(false);
      setActiveTab(target);
    },
    [activeTab, activeDirty]
  );

  const items: TabsProps['items'] = useMemo(
    () => [
      {
        key: 'partner',
        label: '제휴처 통계 속성',
        children:
          activeTab === 'partner' ? (
            <PartnerAttrTab onDirtyChange={handleDirtyChange} />
          ) : null,
      },
      {
        key: 'program',
        label: '특화프로그램',
        children:
          activeTab === 'program' ? (
            <ProgramTab onDirtyChange={handleDirtyChange} />
          ) : null,
      },
      {
        key: 'step2',
        label: '2단계 기준',
        children:
          activeTab === 'step2' ? (
            <Step2Tab onDirtyChange={handleDirtyChange} />
          ) : null,
      },
    ],
    [activeTab, handleDirtyChange]
  );

  return (
    <PagePanel title="통계 기준 설정">
      <p className="sta-set-guide">
        나우다 통계(STA-01)가 쓰는 기준값입니다. 저장하면 통계에 바로 반영됩니다.
      </p>
      <Tabs
        activeKey={activeTab}
        onChange={(key) => void handleTabChange(key)}
        items={items}
      />
    </PagePanel>
  );
}
