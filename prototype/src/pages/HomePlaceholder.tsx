import { Button, Card, Descriptions, Typography } from 'antd';
import { useAuthStore } from '../app/authStore';
import { useMenuPerm } from '../app/permission';
import { useTabsStore } from '../app/tabsStore';
import { validateSession } from '../app/unsaved';
import { useDb } from '../data/db';
import { fmtDateTime } from '../lib/format';

export function HomePlaceholder() {
  const session = useAuthStore((s) => s.session);
  const admins = useDb((s) => s.tables.NWD_ADMIN);
  const roles = useDb((s) => s.tables.NWD_ROLE);
  const openTab = useTabsStore((s) => s.openTab);
  const dummyDataPerm = useMenuPerm('dummyData');

  const admin = admins.find((a) => a.ADMIN_ID === session?.ADMIN_ID);
  const role = roles.find((r) => r.ROLE_ID === admin?.ROLE_ID);

  const handleOpenDummyData = () => {
    if (!validateSession()) return;
    openTab('dummyData');
  };

  return (
    <Card className="home-card">
      <Typography.Title level={4} className="home-title">
        나우다 관리자
      </Typography.Title>

      <ul className="home-guides">
        <li>위쪽 메뉴에서 업무 영역을, 왼쪽 메뉴에서 화면을 고르세요.</li>
        <li>통계는 &apos;나우다 관리 &gt; 통계&apos;에서 볼 수 있습니다. 대시보드는 이후 추가될 예정입니다.</li>
        <li>데이터는 이 브라우저에 저장된 더미 데이터입니다.</li>
      </ul>

      <Descriptions
        bordered
        size="small"
        column={1}
        className="home-admin-info"
        styles={{ label: { width: 120 } }}
        items={[
          { key: 'admin', label: '관리자', children: admin?.ADMIN_NAME ?? '-' },
          { key: 'role', label: '권한', children: role?.ROLE_NAME ?? '-' },
          {
            key: 'prevLogin',
            label: '직전 로그인',
            children: fmtDateTime(session?.PREV_LOGIN_AT),
          },
        ]}
      />

      {dummyDataPerm.read && (
        <div className="home-actions">
          <Button onClick={handleOpenDummyData}>더미 데이터 관리 열기</Button>
        </div>
      )}
    </Card>
  );
}
