import { Button, Form, Input, type InputRef } from 'antd';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useAuthStore } from '../../../app/authStore';
import { useAllMenus } from '../../../app/menu';
import {
  buildPermMapFromRole,
  createEmptyPermMap,
  createFullPermMap,
  isPermMapEqual,
  usePerm,
  type RolePermMap,
} from '../../../app/permission';
import {
  confirmUnsaved,
  getMessageApi,
  getModalApi,
  useUnsavedGuard,
} from '../../../app/unsaved';
import { FormFooter } from '../../../components/FormFooter';
import { PagePanel } from '../../../components/PagePanel';
import { SaveButton, useSaveState } from '../../../components/SaveButton';
import { useDb } from '../../../data/db';
import type { NwdRole, NwdRoleMenu, YN } from '../../../data/types';
import { nowStr } from '../../../lib/format';
import { dupMsg, formatMsg, requiredMsg } from '../../../lib/messages';
import { PermissionMatrix } from './PermissionMatrix';

const ROLE_ID_REGEX = /^[A-Z0-9_]{2,30}$/;

type RoleFormValues = {
  roleId: string;
  roleName: string;
  description: string;
};

type RoleFormField = keyof RoleFormValues;
type RoleFormErrors = Partial<Record<RoleFormField, string>>;

function buildInitialValues(role: NwdRole | null): RoleFormValues {
  if (!role) {
    return {
      roleId: '',
      roleName: '',
      description: '',
    };
  }
  return {
    roleId: role.ROLE_ID,
    roleName: role.ROLE_NAME,
    description: role.DESCRIPTION ?? '',
  };
}

function isSameRoleValues(a: RoleFormValues, b: RoleFormValues): boolean {
  return (
    a.roleId === b.roleId &&
    a.roleName === b.roleName &&
    a.description === b.description
  );
}

export type RoleFormProps = {
  mode: 'create' | 'edit';
  roleId: string | null;
  onBackToList: () => void;
  onCreated: (newRoleId: string) => void;
};

/**
 * SYS-04 권한 등록·수정(화면별 권한 설정) (기획서 6.12절, sys.html SYS-04)
 */
export function RoleForm({ mode, roleId, onBackToList, onCreated }: RoleFormProps) {
  const perm = usePerm();
  const currentAdminId = useAuthStore((s) => s.session?.ADMIN_ID ?? null);

  const roles = useDb((s) => s.tables.NWD_ROLE);
  const roleMenus = useDb((s) => s.tables.NWD_ROLE_MENU);
  const admins = useDb((s) => s.tables.NWD_ADMIN);
  const allMenus = useAllMenus();

  const targetRole = useMemo(
    () => (mode === 'edit' && roleId ? roles.find((r) => r.ROLE_ID === roleId) ?? null : null),
    [mode, roleId, roles]
  );

  const currentAdmin = useMemo(
    () => (currentAdminId ? admins.find((a) => a.ADMIN_ID === currentAdminId) ?? null : null),
    [admins, currentAdminId]
  );

  const [values, setValues] = useState<RoleFormValues>(() => buildInitialValues(targetRole));
  const [savedSnapshot, setSavedSnapshot] = useState<RoleFormValues>(() =>
    buildInitialValues(targetRole)
  );
  const [permMap, setPermMap] = useState<RolePermMap>(() =>
    mode === 'edit'
      ? buildPermMapFromRole(targetRole, roleMenus, allMenus)
      : createEmptyPermMap(allMenus)
  );
  const [savedPermMap, setSavedPermMap] = useState<RolePermMap>(() =>
    mode === 'edit'
      ? buildPermMapFromRole(targetRole, roleMenus, allMenus)
      : createEmptyPermMap(allMenus)
  );
  const [errors, setErrors] = useState<RoleFormErrors>({});
  const saveState = useSaveState();

  const roleIdInputId = useId();
  const roleNameInputId = useId();
  const descInputId = useId();

  const roleIdRef = useRef<InputRef>(null);
  const roleNameRef = useRef<InputRef>(null);

  const isSystem = mode === 'edit' && targetRole?.SYSTEM_YN === 'y';
  const isDeleted = mode === 'edit' && targetRole?.USEYN === 'n';
  // Q-SYS-09: 로그인한 관리자에게 지정된 권한은 스스로 넓힐 수 없도록 읽기 전용
  const isOwnRole =
    mode === 'edit' &&
    !isSystem &&
    !isDeleted &&
    targetRole != null &&
    currentAdmin != null &&
    targetRole.ROLE_ID === currentAdmin.ROLE_ID;

  const canEdit = perm.update && !isSystem && !isDeleted && !isOwnRole;

  // 게시판이 다른 탭에서 추가·복구되어 동적 메뉴가 늘어나면 새 메뉴 키를 초기/저장 맵에 동기화
  useEffect(() => {
    const missing = allMenus.filter((m) => !(m.id in savedPermMap));
    if (missing.length === 0) return;
    const latestFromDb =
      mode === 'edit'
        ? buildPermMapFromRole(targetRole, roleMenus, allMenus)
        : createEmptyPermMap(allMenus);
    setPermMap((prev) => {
      const next = { ...prev };
      for (const m of missing) {
        if (!(m.id in next)) {
          next[m.id] = latestFromDb[m.id];
        }
      }
      return next;
    });
    setSavedPermMap((prev) => {
      const next = { ...prev };
      for (const m of missing) {
        if (!(m.id in next)) {
          next[m.id] = latestFromDb[m.id];
        }
      }
      return next;
    });
  }, [allMenus, mode, targetRole, roleMenus, savedPermMap]);

  const effectivePermMap = useMemo(
    () => (isSystem ? createFullPermMap(allMenus) : permMap),
    [isSystem, allMenus, permMap]
  );

  const isDirty =
    canEdit &&
    (!isSameRoleValues(values, savedSnapshot) ||
      !isPermMapEqual(permMap, savedPermMap, allMenus));
  useUnsavedGuard(isDirty);

  // 이 권한을 쓰는 사용여부 Y 관리자 수 (D-12③, Q-SYS-05)
  const assignedAdminCount = useMemo(() => {
    if (mode !== 'edit' || !targetRole) return 0;
    return admins.filter((a) => a.ROLE_ID === targetRole.ROLE_ID && a.USEYN === 'y').length;
  }, [mode, targetRole, admins]);

  // Q-SYS-08: 삭제된 권한 복구 시 같은 권한명의 사용 중 권한 존재 여부
  const restoreNameConflict = useMemo(() => {
    if (!isDeleted || !targetRole) return false;
    const targetName = targetRole.ROLE_NAME.trim();
    return roles.some(
      (r) =>
        r.USEYN === 'y' &&
        r.ROLE_ID !== targetRole.ROLE_ID &&
        r.ROLE_NAME.trim() === targetName
    );
  }, [isDeleted, targetRole, roles]);

  const updateField = <K extends RoleFormField>(field: K, nextValue: RoleFormValues[K]) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    saveState.reset();
  };

  const handlePermMapChange = (next: RolePermMap) => {
    setPermMap(next);
    saveState.reset();
  };

  const focusFirstError = (nextErrors: RoleFormErrors) => {
    if (nextErrors.roleId) {
      roleIdRef.current?.focus();
      roleIdRef.current?.input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (nextErrors.roleName) {
      roleNameRef.current?.focus();
      roleNameRef.current?.input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleSave = () => {
    if (!canEdit) return;

    const nextErrors: RoleFormErrors = {};
    const rawId = values.roleId;
    const trimmedName = values.roleName.trim();
    const trimmedDesc = values.description.trim();

    // 1. 권한 ID (신규 필수, 대문자·숫자·밑줄 2~30자, 중복 불가)
    if (mode === 'create') {
      if (!rawId.trim()) {
        nextErrors.roleId = requiredMsg('권한 ID', 'input');
      } else if (!ROLE_ID_REGEX.test(rawId)) {
        nextErrors.roleId = formatMsg('권한 ID', '영문 대문자·숫자·밑줄 2~30자');
      } else if (roles.some((r) => r.ROLE_ID === rawId)) {
        nextErrors.roleId = dupMsg('권한 ID');
      }
    }

    // 2. 권한명 (필수, 30자 이내, 사용 중 권한끼리 중복 불가)
    if (!trimmedName) {
      nextErrors.roleName = requiredMsg('권한명', 'input');
    } else if (trimmedName.length > 30) {
      nextErrors.roleName = '권한명은 30자 이내로 입력하세요.';
    } else {
      const dupName = roles.some(
        (r) =>
          r.USEYN === 'y' &&
          (mode === 'create' || r.ROLE_ID !== roleId) &&
          r.ROLE_NAME.trim() === trimmedName
      );
      if (dupName) {
        nextErrors.roleName = '같은 이름의 권한이 있습니다.';
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      saveState.setInvalid();
      focusFirstError(nextErrors);
      return;
    }

    const db = useDb.getState();
    const targetRoleId = mode === 'create' ? rawId : (roleId ?? rawId);

    // 1) NWD_ROLE 저장
    if (mode === 'create') {
      db.insert('NWD_ROLE', {
        ROLE_ID: targetRoleId,
        ROLE_NAME: trimmedName,
        DESCRIPTION: trimmedDesc || null,
        SYSTEM_YN: 'n',
        USEYN: 'y',
      });
    } else {
      db.update('NWD_ROLE', targetRoleId, {
        ROLE_NAME: trimmedName,
        DESCRIPTION: trimmedDesc || null,
      });
    }

    // 2) NWD_ROLE_MENU: 현재 동적 메뉴 트리의 모든 메뉴에 대해 행 생성/갱신 (SUPER 제외)
    //    트리에 없는 메뉴(삭제된 게시판 등)의 기존 행은 건드리지 않고 유지한다 (기획서 4.4절·6.12절)
    const now = nowStr();
    const actor = useAuthStore.getState().session?.ADMIN_ID ?? 'admin';
    const currentRoleMenus = useDb.getState().tables.NWD_ROLE_MENU;

    const existingForRole = new Map<string, NwdRoleMenu>();
    const otherRoleMenus: NwdRoleMenu[] = [];
    for (const row of currentRoleMenus) {
      if (row.ROLE_ID === targetRoleId) {
        existingForRole.set(row.MENU_ID, row);
      } else {
        otherRoleMenus.push(row);
      }
    }

    const activeMenuIdSet = new Set<string>(allMenus.map((m) => m.id));
    const preservedForRole: NwdRoleMenu[] = [];
    for (const [menuId, row] of existingForRole.entries()) {
      if (!activeMenuIdSet.has(menuId)) {
        preservedForRole.push(row);
      }
    }

    const updatedForRole: NwdRoleMenu[] = allMenus.map((menu) => {
      const cell = permMap[menu.id] ?? { read: false, update: false, download: false };
      const readYn: YN = cell.read ? 'y' : 'n';
      const updateYn: YN = cell.read && menu.caps.update && cell.update ? 'y' : 'n';
      const downloadYn: YN = cell.read && menu.caps.download && cell.download ? 'y' : 'n';
      const prev = existingForRole.get(menu.id);

      if (prev) {
        return {
          ...prev,
          READ_YN: readYn,
          UPDATE_YN: updateYn,
          DOWNLOAD_YN: downloadYn,
          MODIFIER: actor,
          CHANGED: now,
        };
      }
      return {
        ROLE_ID: targetRoleId,
        MENU_ID: menu.id,
        READ_YN: readYn,
        UPDATE_YN: updateYn,
        DOWNLOAD_YN: downloadYn,
        OWNER: actor,
        CREATED: now,
        MODIFIER: actor,
        CHANGED: now,
      };
    });

    db.replaceRows('NWD_ROLE_MENU', [
      ...otherRoleMenus,
      ...preservedForRole,
      ...updatedForRole,
    ]);

    const nextSavedValues: RoleFormValues = {
      roleId: targetRoleId,
      roleName: trimmedName,
      description: trimmedDesc,
    };
    const nextNormalizedPermMap: RolePermMap = {};
    for (const menu of allMenus) {
      const cell = permMap[menu.id] ?? { read: false, update: false, download: false };
      nextNormalizedPermMap[menu.id] = {
        read: cell.read,
        update: cell.read && menu.caps.update && cell.update,
        download: cell.read && menu.caps.download && cell.download,
      };
    }

    setErrors({});
    setValues(nextSavedValues);
    setSavedSnapshot(nextSavedValues);
    setPermMap(nextNormalizedPermMap);
    setSavedPermMap(nextNormalizedPermMap);
    saveState.setSaved();
    getMessageApi().success('권한을 저장했습니다. 변경 내용은 바로 적용됩니다.');

    if (mode === 'create') {
      onCreated(targetRoleId);
    }
  };

  const handleDelete = () => {
    if (!canEdit || mode !== 'edit' || !targetRole) return;
    const liveAssigned = useDb
      .getState()
      .tables.NWD_ADMIN.filter(
        (a) => a.ROLE_ID === targetRole.ROLE_ID && a.USEYN === 'y'
      ).length;
    if (liveAssigned > 0) {
      getMessageApi().warning(
        `이 권한을 쓰는 관리자 ${liveAssigned}명이 있어 삭제할 수 없습니다. 먼저 다른 권한으로 바꾸세요.`
      );
      return;
    }

    getModalApi().confirm({
      title: null,
      icon: null,
      content: '권한을 삭제할까요? 삭제한 권한은 관리자에게 지정할 수 없습니다.',
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: () => {
        useDb.getState().update('NWD_ROLE', targetRole.ROLE_ID, { USEYN: 'n' });
        getMessageApi().success('권한을 삭제했습니다.');
        onBackToList();
      },
    });
  };

  const handleRestore = () => {
    if (!perm.update || !isDeleted || !targetRole || restoreNameConflict) return;
    useDb.getState().update('NWD_ROLE', targetRole.ROLE_ID, { USEYN: 'y' });
    getMessageApi().success('권한을 복구했습니다.');
  };

  const handleCancel = async () => {
    if (isDirty) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    onBackToList();
  };

  const panelTitle = mode === 'create' ? '권한 등록' : '권한 수정';

  const footerLeft =
    mode === 'edit' && canEdit ? (
      assignedAdminCount > 0 ? (
        <div className="sys-delete-blocked">
          <Button danger disabled>
            삭제
          </Button>
          <span className="sys-form-protect-note">
            이 권한을 쓰는 관리자 {assignedAdminCount}명이 있어 삭제할 수 없습니다. 먼저 다른 권한으로 바꾸세요.
          </span>
        </div>
      ) : (
        <Button danger onClick={handleDelete}>
          삭제
        </Button>
      )
    ) : null;

  return (
    <PagePanel title={panelTitle}>
      {isSystem && (
        <div className="sys-proto-notice sys-role-top-notice">
          시스템 권한은 모든 화면·기능을 가지며 바꿀 수 없습니다.
        </div>
      )}

      {isDeleted && (
        <div className="sys-deleted-banner">
          <span className="sys-deleted-text">삭제된 권한입니다.</span>
          {perm.update && (
            <div className="sys-deleted-actions">
              <Button
                size="small"
                disabled={restoreNameConflict}
                onClick={handleRestore}
              >
                복구
              </Button>
              {restoreNameConflict && (
                <span className="sys-form-protect-note">
                  같은 이름의 권한이 있습니다.
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {isOwnRole && perm.update && (
        <div className="sys-proto-notice sys-role-top-notice">
          로그인한 본인에게 지정된 권한은 수정하거나 삭제할 수 없습니다.
        </div>
      )}

      <Form component="div" disabled={!canEdit} className="sys-antd-form">
        <div className="sys-form-table">
          {/* 권한 ID */}
          <div className="sys-form-row">
            <div className={`sys-form-th${mode === 'create' ? ' is-required' : ''}`}>
              <label htmlFor={roleIdInputId}>권한 ID</label>
            </div>
            <div className="sys-form-td">
              <div className="sys-form-field">
                <div className="sys-form-inline">
                  <Input
                    ref={roleIdRef}
                    id={roleIdInputId}
                    value={values.roleId}
                    disabled={!canEdit || mode === 'edit'}
                    status={errors.roleId ? 'error' : undefined}
                    onChange={(e) => updateField('roleId', e.target.value)}
                    placeholder={mode === 'create' ? '영문 대문자·숫자·밑줄 2~30자' : undefined}
                    autoComplete="off"
                    className="sys-input-md"
                  />
                  {mode === 'edit' && (
                    <span className="sys-form-help">수정할 수 없습니다</span>
                  )}
                </div>
                {errors.roleId && (
                  <div className="sys-form-error" role="alert">
                    {errors.roleId}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 권한명 */}
          <div className="sys-form-row">
            <div className="sys-form-th is-required">
              <label htmlFor={roleNameInputId}>권한명</label>
            </div>
            <div className="sys-form-td">
              <div className="sys-form-field">
                <Input
                  ref={roleNameRef}
                  id={roleNameInputId}
                  value={values.roleName}
                  maxLength={30}
                  showCount
                  status={errors.roleName ? 'error' : undefined}
                  onChange={(e) => updateField('roleName', e.target.value)}
                  className="sys-input-md"
                />
                {errors.roleName && (
                  <div className="sys-form-error" role="alert">
                    {errors.roleName}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 설명 */}
          <div className="sys-form-row">
            <div className="sys-form-th">
              <label htmlFor={descInputId}>설명</label>
            </div>
            <div className="sys-form-td">
              <div className="sys-form-field">
                <Input
                  id={descInputId}
                  value={values.description}
                  maxLength={100}
                  showCount
                  onChange={(e) => updateField('description', e.target.value)}
                  className="sys-input-xl"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="sys-perm-section">
          <div className="sys-perm-section-title">화면별 권한</div>
          <PermissionMatrix
            value={effectivePermMap}
            onChange={handlePermMapChange}
            disabled={!canEdit}
          />
        </div>
      </Form>

      <FormFooter left={footerLeft}>
        <Button onClick={() => void handleCancel()}>취소</Button>
        {canEdit && <SaveButton state={saveState.state} onClick={handleSave} />}
      </FormFooter>
    </PagePanel>
  );
}
