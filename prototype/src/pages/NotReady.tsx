import { Card, Typography } from 'antd';

export type NotReadyProps = {
  screenId: string;
  label: string;
  taskId: string;
};

export function NotReady({ screenId, label, taskId }: NotReadyProps) {
  return (
    <Card className="not-ready-card">
      <Typography.Text>
        {screenId} {label} — 작업 단위 {taskId}에서 구현됩니다.
      </Typography.Text>
    </Card>
  );
}
