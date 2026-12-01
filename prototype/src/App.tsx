import { App as AntdApp, Spin } from 'antd';
import { useEffect, useRef } from 'react';
import { AppLayout } from './app/AppLayout';
import { useAuthStore } from './app/authStore';
import { setFeedbackApi, validateSession } from './app/unsaved';
import { useDb } from './data/db';
import { runDailyMemberStat } from './data/queries/memberDailyStat';
import { LoginPage } from './pages/LoginPage';

export function App() {
  const { modal, message } = AntdApp.useApp();
  const hydrated = useDb((s) => s.hydrated);
  const versionResetNotice = useDb((s) => s.versionResetNotice);
  const consumeVersionResetNotice = useDb((s) => s.consumeVersionResetNotice);
  const session = useAuthStore((s) => s.session);
  const versionNotifiedRef = useRef(false);
  const dailyStatRanRef = useRef(false);

  useEffect(() => {
    setFeedbackApi(modal, message);
  }, [modal, message]);

  useEffect(() => {
    if (!hydrated || dailyStatRanRef.current) return;
    dailyStatRanRef.current = true;
    runDailyMemberStat({ rerunYesterday: false });
  }, [hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    if (versionResetNotice && !versionNotifiedRef.current) {
      versionNotifiedRef.current = true;
      consumeVersionResetNotice();
      message.info('더미 데이터 구조가 바뀌어 초기화했습니다.');
    }
  }, [hydrated, versionResetNotice, consumeVersionResetNotice, message]);

  useEffect(() => {
    if (!hydrated || !session) return;
    validateSession();
  }, [hydrated, session]);

  if (!hydrated) {
    return (
      <div className="app-loading">
        <Spin size="large" />
        <span>불러오는 중</span>
      </div>
    );
  }

  return session ? <AppLayout /> : <LoginPage />;
}
