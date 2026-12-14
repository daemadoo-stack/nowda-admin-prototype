import { FileExcelOutlined } from '@ant-design/icons';
import { Button, Card, Empty } from 'antd';
import { useState, type ReactNode } from 'react';
import { usePerm } from '../../app/permission';
import { getMessageApi } from '../../app/unsaved';
import { downloadStatExcel, type StatCardExcel } from './statFormat';

export type StatCardProps = {
  title: string;
  sub?: ReactNode;
  extra?: ReactNode;
  excel?: StatCardExcel;
  empty?: boolean;
  className?: string;
  children?: ReactNode;
};

/**
 * STA-01 공통 카드 부품 (기획서 6.22.2절 '카드 공통', T43)
 * - 머리: 제목 + 회색 부제, 오른쪽에 카드 전용 전환 버튼(extra)과 [엑셀]
 * - [엑셀]은 usePerm().download가 있을 때만 표시, 사유 입력·다운로드 이력 없음
 * - empty가 true면 antd Empty("조건에 맞는 자료가 없습니다.") 표시 + [엑셀] 비활성
 */
export function StatCard({
  title,
  sub,
  extra,
  excel,
  empty = false,
  className,
  children,
}: StatCardProps) {
  const perm = usePerm();
  const [downloading, setDownloading] = useState(false);

  const canShowExcel = Boolean(excel) && perm.download;
  const excelDisabled = empty || !excel || excel.rows.length === 0;

  const handleExcelClick = async () => {
    if (!excel || excelDisabled || downloading) return;
    setDownloading(true);
    try {
      await downloadStatExcel(title, excel);
      getMessageApi().success('다운로드했습니다.');
    } catch {
      getMessageApi().error('다운로드에 실패했습니다.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Card
      size="small"
      className={`sta-card${className ? ` ${className}` : ''}`}
      styles={{ body: { padding: '14px 16px' } }}
    >
      <div className="sta-card-head">
        <div className="sta-card-title-wrap">
          <div className="sta-card-title">{title}</div>
          {sub && <div className="sta-card-sub">{sub}</div>}
        </div>
        {(extra || canShowExcel) && (
          <div className="sta-card-actions sta-no-print">
            {extra}
            {canShowExcel && (
              <Button
                size="small"
                className="sta-excel-btn"
                icon={<FileExcelOutlined />}
                disabled={excelDisabled}
                loading={downloading}
                onClick={() => void handleExcelClick()}
              >
                엑셀
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="sta-card-body">
        {empty ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="조건에 맞는 자료가 없습니다."
            className="sta-card-empty"
          />
        ) : (
          children
        )}
      </div>
    </Card>
  );
}
