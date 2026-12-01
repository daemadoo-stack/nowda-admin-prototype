import { FileExcelOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useAuthStore } from '../app/authStore';
import { findMenuIn, useMenuTree } from '../app/menu';
import { usePerm } from '../app/permission';
import { getMessageApi } from '../app/unsaved';
import { useDb } from '../data/db';
import type { PrivacyReason } from '../data/types';
import { exportXlsx } from '../lib/excel';
import { nowStr } from '../lib/format';
import { PrivacyReasonModal } from './PrivacyReasonModal';

export type ExcelColumn<T> = {
  header: string;
  value: (row: T, index: number) => string | number;
};

export type ExcelButtonProps<T> = {
  fileBaseName: string;
  sheetName?: string;
  columns: ExcelColumn<T>[];
  rows: T[];
  conditions?: string;
  screenId?: string;
};

/**
 * 공통 엑셀 다운로드 버튼 (기획서 4.5절 CR-15, 4.6절, CMN-P04)
 * - usePerm().download가 false면 그리지 않는다.
 * - rows가 0건이면 "내려받을 데이터가 없습니다." 메시지 표시 (팝업 없음)
 * - 개인정보 메뉴(menu.tsx의 privacy)면 PrivacyReasonModal을 먼저 띄우고 NWD_PRIVACY_LOG 저장 후 다운로드
 */
export function ExcelButton<T>({
  fileBaseName,
  sheetName,
  columns,
  rows,
  conditions = '',
  screenId,
}: ExcelButtonProps<T>) {
  const perm = usePerm();
  const menuTree = useMenuTree();
  const [modalOpen, setModalOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);

  if (!perm.download) {
    return null;
  }

  const menuEntry = findMenuIn(menuTree, perm.menuId);
  const isPrivacy = Boolean(menuEntry?.item.privacy);
  const resolvedScreenId = screenId ?? menuEntry?.item.screenId ?? perm.menuId;

  const runDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const timestamp = dayjs().format('YYYYMMDD_HHmmss');
      const fileName = `${fileBaseName}_${timestamp}.xlsx`;
      const headers = columns.map((c) => c.header);
      const dataRows = rows.map((row, index) =>
        columns.map((col) => col.value(row, index))
      );
      await exportXlsx(fileName, sheetName ?? fileBaseName, headers, dataRows);
      setModalOpen(false);
      getMessageApi().success('다운로드했습니다.');
    } catch {
      setModalOpen(false);
      getMessageApi().error('다운로드에 실패했습니다.');
    } finally {
      setDownloading(false);
    }
  };

  const handleClick = () => {
    if (rows.length === 0) {
      getMessageApi().warning('내려받을 데이터가 없습니다.');
      return;
    }
    if (isPrivacy) {
      setModalOpen(true);
      return;
    }
    void runDownload();
  };

  const handleReasonConfirm = async (reason: PrivacyReason, detail: string) => {
    if (downloading) return;
    const adminId = useAuthStore.getState().session?.ADMIN_ID?.trim();
    if (!adminId) {
      setModalOpen(false);
      getMessageApi().error('로그인 정보를 확인할 수 없습니다. 다시 로그인하세요.');
      return;
    }
    const db = useDb.getState();
    const logId = db.nextId('PLG', 8);
    db.insert('NWD_PRIVACY_LOG', {
      LOGID: logId,
      ADMIN_ID: adminId,
      SCREEN_ID: resolvedScreenId,
      REASON: reason,
      REASON_DETAIL: detail ? detail : null,
      ROW_COUNT: rows.length,
      CONDITIONS: conditions,
      CREATED: nowStr(),
    });
    await runDownload();
  };

  return (
    <>
      <Button
        className="excel-download-btn"
        icon={<FileExcelOutlined />}
        loading={downloading}
        onClick={handleClick}
      >
        엑셀 다운로드
      </Button>
      {isPrivacy && (
        <PrivacyReasonModal
          open={modalOpen}
          loading={downloading}
          onCancel={() => {
            if (!downloading) setModalOpen(false);
          }}
          onConfirm={(reason, detail) => {
            void handleReasonConfirm(reason, detail);
          }}
        />
      )}
    </>
  );
}
