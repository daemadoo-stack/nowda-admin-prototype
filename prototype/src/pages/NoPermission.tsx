import { LockOutlined } from '@ant-design/icons';
import { Card, Typography } from 'antd';

export function NoPermission() {
  return (
    <Card className="no-permission-card">
      <div className="no-permission-inner">
        <LockOutlined className="no-permission-icon" />
        <Typography.Text>이 화면에 접근할 권한이 없습니다.</Typography.Text>
      </div>
    </Card>
  );
}
