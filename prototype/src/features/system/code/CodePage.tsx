import { Button, Table, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePerm } from '../../../app/permission';
import { useUnsavedGuard } from '../../../app/unsaved';
import { PagePanel } from '../../../components/PagePanel';
import { YnTag } from '../../../components/YnTag';
import { useDb } from '../../../data/db';
import type { NwdCode, NwdCodeGroup } from '../../../data/types';
import { fmtNumber } from '../../../lib/format';
import { CodeGroupModal } from './CodeGroupModal';
import { CodeModal } from './CodeModal';

function compareGroupId(a: NwdCodeGroup, b: NwdCodeGroup): number {
  const al = a.GROUP_ID.toLowerCase();
  const bl = b.GROUP_ID.toLowerCase();
  if (al !== bl) return al < bl ? -1 : 1;
  if (a.GROUP_ID !== b.GROUP_ID) return a.GROUP_ID < b.GROUP_ID ? -1 : 1;
  return 0;
}

function compareCode(a: NwdCode, b: NwdCode): number {
  if (a.SORT_ORDER !== b.SORT_ORDER) return a.SORT_ORDER - b.SORT_ORDER;
  return a.CODE.localeCompare(b.CODE);
}

/**
 * SYS-05 공통코드 관리 (기획서 6.13절, sys.html SYS-05)
 */
export function CodePage() {
  const perm = usePerm();
  const canEdit = perm.update;

  const codeGroups = useDb((s) => s.tables.NWD_CODE_GROUP);
  const codes = useDb((s) => s.tables.NWD_CODE);

  const sortedGroups = useMemo(
    () => [...codeGroups].sort(compareGroupId),
    [codeGroups]
  );

  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(
    () => sortedGroups[0]?.GROUP_ID ?? null
  );

  const selectedGroup = useMemo(() => {
    if (selectedGroupId) {
      const found = sortedGroups.find((g) => g.GROUP_ID === selectedGroupId);
      if (found) return found;
    }
    return sortedGroups[0] ?? null;
  }, [sortedGroups, selectedGroupId]);

  const sortedCodes = useMemo(() => {
    if (!selectedGroup) return [];
    return codes
      .filter((c) => c.GROUP_ID === selectedGroup.GROUP_ID)
      .sort(compareCode);
  }, [codes, selectedGroup]);

  // SYS-05-P01 그룹 입력 팝업 상태
  const [groupModal, setGroupModal] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    groupId: string | null;
  }>({ open: false, mode: 'create', groupId: null });

  // SYS-05-P02 코드 입력 팝업 상태
  const [codeModal, setCodeModal] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    codeKey: string | null;
  }>({ open: false, mode: 'create', codeKey: null });

  const [groupModalDirty, setGroupModalDirty] = useState(false);
  const [codeModalDirty, setCodeModalDirty] = useState(false);
  useUnsavedGuard(groupModalDirty || codeModalDirty);

  // 수정 권한이 사라지면 열린 입력 팝업 닫기
  useEffect(() => {
    if (!canEdit) {
      setGroupModal((prev) => (prev.open ? { ...prev, open: false } : prev));
      setCodeModal((prev) => (prev.open ? { ...prev, open: false } : prev));
    }
  }, [canEdit]);

  const editingGroup = useMemo(() => {
    if (groupModal.mode !== 'edit' || !groupModal.groupId) return null;
    return codeGroups.find((g) => g.GROUP_ID === groupModal.groupId) ?? null;
  }, [groupModal, codeGroups]);

  const editingCode = useMemo(() => {
    if (codeModal.mode !== 'edit' || !codeModal.codeKey || !selectedGroup) return null;
    return (
      codes.find(
        (c) => c.GROUP_ID === selectedGroup.GROUP_ID && c.CODE === codeModal.codeKey
      ) ?? null
    );
  }, [codeModal, codes, selectedGroup]);

  const openCreateGroup = useCallback(() => {
    setGroupModal({ open: true, mode: 'create', groupId: null });
  }, []);

  const openEditGroup = useCallback((group: NwdCodeGroup) => {
    setSelectedGroupId(group.GROUP_ID);
    setGroupModal({ open: true, mode: 'edit', groupId: group.GROUP_ID });
  }, []);

  const openCreateCode = useCallback(() => {
    if (!selectedGroup || selectedGroup.SYSTEM_YN === 'y') return;
    setCodeModal({ open: true, mode: 'create', codeKey: null });
  }, [selectedGroup]);

  const openEditCode = useCallback((code: NwdCode) => {
    setCodeModal({ open: true, mode: 'edit', codeKey: code.CODE });
  }, []);

  const handleGroupSaved = useCallback((savedGroupId: string, mode: 'create' | 'edit') => {
    if (mode === 'create') {
      setSelectedGroupId(savedGroupId);
    }
  }, []);

  const groupColumns: ColumnsType<NwdCodeGroup> = useMemo(() => {
    const base: ColumnsType<NwdCodeGroup> = [
      {
        title: '그룹 ID',
        dataIndex: 'GROUP_ID',
        key: 'GROUP_ID',
        align: 'left',
        render: (val: string) => <span className="mono-text code-group-id-cell">{val}</span>,
      },
      {
        title: '그룹명',
        dataIndex: 'GROUP_NAME',
        key: 'GROUP_NAME',
        align: 'left',
        render: (val: string) => <span className="code-group-name-cell">{val}</span>,
      },
      {
        title: '시스템',
        dataIndex: 'SYSTEM_YN',
        key: 'SYSTEM_YN',
        width: 48,
        align: 'center',
        render: (val: string) =>
          val === 'y' ? <Tag style={{ marginInlineEnd: 0 }}>시스템</Tag> : null,
      },
      {
        title: '사용여부',
        dataIndex: 'USEYN',
        key: 'USEYN',
        width: 54,
        align: 'center',
        render: (val: string) => <YnTag value={val} />,
      },
    ];

    if (canEdit) {
      base.push({
        title: '관리',
        key: 'action',
        width: 42,
        align: 'center',
        render: (_val, record) => (
          <Button
            size="small"
            onClick={(e) => {
              e.stopPropagation();
              openEditGroup(record);
            }}
          >
            수정
          </Button>
        ),
      });
    }

    return base;
  }, [canEdit, openEditGroup]);

  const codeColumns: ColumnsType<NwdCode> = useMemo(() => {
    const base: ColumnsType<NwdCode> = [
      {
        title: '코드',
        dataIndex: 'CODE',
        key: 'CODE',
        align: 'left',
        render: (val: string) => <span className="mono-text">{val}</span>,
      },
      {
        title: '코드명',
        dataIndex: 'CODE_NAME',
        key: 'CODE_NAME',
        align: 'left',
      },
      {
        title: '정렬순서',
        dataIndex: 'SORT_ORDER',
        key: 'SORT_ORDER',
        width: 84,
        align: 'center',
      },
      {
        title: '사용여부',
        dataIndex: 'USEYN',
        key: 'USEYN',
        width: 84,
        align: 'center',
        render: (val: string) => <YnTag value={val} />,
      },
    ];

    if (canEdit) {
      base.push({
        title: '관리',
        key: 'action',
        width: 76,
        align: 'center',
        render: (_val, record) => (
          <Button size="small" onClick={() => openEditCode(record)}>
            수정
          </Button>
        ),
      });
    }

    return base;
  }, [canEdit, openEditCode]);

  const isSelectedSystem = selectedGroup?.SYSTEM_YN === 'y';

  return (
    <PagePanel title="공통코드 관리">
      <div className="code-page-split">
        {/* 왼쪽 (약 40%): 코드 그룹 */}
        <section className="code-pane code-pane-left" aria-label="코드 그룹 목록">
          <div className="code-pane-head">
            <div className="code-pane-total">
              코드 그룹 · 총 <strong>{fmtNumber(sortedGroups.length)}</strong>건
            </div>
            {canEdit && (
              <Button type="primary" onClick={openCreateGroup}>
                그룹 추가
              </Button>
            )}
          </div>

          <Table<NwdCodeGroup>
            rowKey="GROUP_ID"
            size="small"
            bordered
            columns={groupColumns}
            dataSource={sortedGroups}
            pagination={false}
            locale={{
              emptyText: <div className="data-table-empty">표시할 데이터가 없습니다.</div>,
            }}
            onRow={(record) => ({
              onClick: () => setSelectedGroupId(record.GROUP_ID),
            })}
            rowClassName={(record) =>
              record.GROUP_ID === selectedGroup?.GROUP_ID
                ? 'data-table-row-clickable code-group-row-selected'
                : 'data-table-row-clickable'
            }
          />
        </section>

        {/* 오른쪽 (약 60%): 선택한 그룹의 코드 */}
        <section className="code-pane code-pane-right" aria-label="공통코드 목록">
          <div className="code-pane-head code-right-head">
            <div className="code-group-heading">
              {selectedGroup ? (
                <>
                  <div className="code-group-title">
                    <strong>{selectedGroup.GROUP_NAME}</strong>{' '}
                    <span className="mono-text code-group-id-sub">
                      ({selectedGroup.GROUP_ID})
                    </span>
                  </div>
                  {selectedGroup.DESCRIPTION && (
                    <div className="code-group-desc">{selectedGroup.DESCRIPTION}</div>
                  )}
                </>
              ) : (
                <div className="code-group-title">코드 그룹을 선택하세요.</div>
              )}
            </div>

            {canEdit && selectedGroup && !isSelectedSystem && (
              <Button type="primary" onClick={openCreateCode}>
                코드 추가
              </Button>
            )}
          </div>

          {isSelectedSystem && (
            <div className="code-system-notice">
              화면·데이터 구조와 연결된 시스템 코드라 추가하거나 사용 중지할 수 없습니다(언어는 5개 고정).
            </div>
          )}

          <div className="code-pane-total code-right-total">
            총 <strong>{fmtNumber(sortedCodes.length)}</strong>건
          </div>

          <Table<NwdCode>
            rowKey={(record) => `${record.GROUP_ID}|${record.CODE}`}
            size="small"
            bordered
            columns={codeColumns}
            dataSource={sortedCodes}
            pagination={false}
            scroll={{ x: 'max-content' }}
            locale={{
              emptyText: <div className="data-table-empty">표시할 데이터가 없습니다.</div>,
            }}
          />
        </section>
      </div>

      <CodeGroupModal
        open={groupModal.open}
        mode={groupModal.mode}
        group={editingGroup}
        onClose={() => setGroupModal((prev) => ({ ...prev, open: false }))}
        onSaved={handleGroupSaved}
        onDirtyChange={setGroupModalDirty}
      />

      <CodeModal
        open={codeModal.open}
        mode={codeModal.mode}
        group={selectedGroup}
        code={editingCode}
        onClose={() => setCodeModal((prev) => ({ ...prev, open: false }))}
        onDirtyChange={setCodeModalDirty}
      />
    </PagePanel>
  );
}
