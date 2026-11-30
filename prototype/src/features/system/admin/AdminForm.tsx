import { Button, Form, Input, Select, type InputRef } from 'antd';
import type { BaseSelectRef } from 'rc-select';
import { useId, useMemo, useRef, useState } from 'react';
import { useAuthStore } from '../../../app/authStore';
import { sortRoles, summarizeRolePerms, usePerm } from '../../../app/permission';
import { confirmUnsaved, getMessageApi, useUnsavedGuard } from '../../../app/unsaved';
import { FormFooter } from '../../../components/FormFooter';
import { PagePanel } from '../../../components/PagePanel';
import { SaveButton, useSaveState } from '../../../components/SaveButton';
import { YnRadio } from '../../../components/YnRadio';
import { useDb } from '../../../data/db';
import type { NwdAdmin, YN } from '../../../data/types';
import { dupMsg, formatMsg, requiredMsg } from '../../../lib/messages';

const ADMIN_ID_REGEX = /^[a-z0-9]{4,20}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type AdminFormValues = {
  adminId: string;
  adminName: string;
  email: string;
  password: string;
  passwordConfirm: string;
  roleId: string;
  useYn: YN;
};

type AdminFormField = keyof AdminFormValues;
type AdminFormErrors = Partial<Record<AdminFormField, string>>;

function buildInitialValues(admin: NwdAdmin | null): AdminFormValues {
  if (!admin) {
    return {
      adminId: '',
      adminName: '',
      email: '',
      password: '',
      passwordConfirm: '',
      roleId: '',
      useYn: 'y',
    };
  }
  return {
    adminId: admin.ADMIN_ID,
    adminName: admin.ADMIN_NAME,
    email: admin.EMAIL ?? '',
    password: '',
    passwordConfirm: '',
    roleId: admin.ROLE_ID,
    useYn: admin.USEYN,
  };
}

function isSameValues(a: AdminFormValues, b: AdminFormValues): boolean {
  return (
    a.adminId === b.adminId &&
    a.adminName === b.adminName &&
    a.email === b.email &&
    a.password === b.password &&
    a.passwordConfirm === b.passwordConfirm &&
    a.roleId === b.roleId &&
    a.useYn === b.useYn
  );
}

export type AdminFormProps = {
  mode: 'create' | 'edit';
  adminId: string | null;
  onBackToList: () => void;
  onCreated: (newAdminId: string) => void;
};

/**
 * SYS-02 관리자 계정 등록·수정 (기획서 6.11절, sys.html SYS-02)
 */
export function AdminForm({ mode, adminId, onBackToList, onCreated }: AdminFormProps) {
  const perm = usePerm();
  const canEdit = perm.update;

  const currentAdminId = useAuthStore((s) => s.session?.ADMIN_ID ?? null);

  const admins = useDb((s) => s.tables.NWD_ADMIN);
  const roles = useDb((s) => s.tables.NWD_ROLE);
  const roleMenus = useDb((s) => s.tables.NWD_ROLE_MENU);

  const targetAdmin = useMemo(
    () => (mode === 'edit' && adminId ? admins.find((a) => a.ADMIN_ID === adminId) ?? null : null),
    [mode, adminId, admins]
  );

  const [values, setValues] = useState<AdminFormValues>(() => buildInitialValues(targetAdmin));
  const [savedSnapshot, setSavedSnapshot] = useState<AdminFormValues>(() =>
    buildInitialValues(targetAdmin)
  );
  const [errors, setErrors] = useState<AdminFormErrors>({});
  const saveState = useSaveState();

  // 입력란 접근성 ID 및 첫 오류 이동용 ref (D-15⑥, CR-18)
  const idInputId = useId();
  const nameInputId = useId();
  const emailInputId = useId();
  const pwInputId = useId();
  const pwConfirmInputId = useId();
  const roleSelectId = useId();
  const useYnInputId = useId();

  const adminIdRef = useRef<InputRef>(null);
  const adminNameRef = useRef<InputRef>(null);
  const emailRef = useRef<InputRef>(null);
  const passwordRef = useRef<InputRef>(null);
  const passwordConfirmRef = useRef<InputRef>(null);
  const roleRef = useRef<BaseSelectRef>(null);
  const roleWrapRef = useRef<HTMLDivElement>(null);
  const useYnWrapRef = useRef<HTMLDivElement>(null);

  const isDirty = canEdit && !isSameValues(values, savedSnapshot);
  useUnsavedGuard(isDirty);

  // D-12⑤: 본인 계정 보호
  const isSelf = mode === 'edit' && adminId != null && adminId === currentAdminId;

  // D-12⑥: 사용여부 Y인 최고관리자 계정이 1개뿐일 때 보호
  const superRoleIds = useMemo(
    () => new Set(roles.filter((r) => r.SYSTEM_YN === 'y').map((r) => r.ROLE_ID)),
    [roles]
  );

  const isLastActiveSuper = useMemo(() => {
    if (mode !== 'edit' || !targetAdmin) return false;
    if (targetAdmin.USEYN !== 'y' || !superRoleIds.has(targetAdmin.ROLE_ID)) return false;
    const activeSuperCount = admins.filter(
      (a) => a.USEYN === 'y' && superRoleIds.has(a.ROLE_ID)
    ).length;
    return activeSuperCount <= 1;
  }, [mode, targetAdmin, admins, superRoleIds]);

  const roleUseYnLocked = !canEdit || isSelf || isLastActiveSuper;

  // 권한 선택지: 사용여부 Y 권한만 (현재 지정된 권한이 삭제된 권한이면 이름 표시용 비활성 항목을 끝에 추가)
  const activeRoles = useMemo(
    () => sortRoles(roles.filter((r) => r.USEYN === 'y')),
    [roles]
  );

  const selectedRole = useMemo(
    () => roles.find((r) => r.ROLE_ID === values.roleId) ?? null,
    [roles, values.roleId]
  );

  const roleSelectOptions = useMemo(() => {
    const options: { value: string; label: string; disabled?: boolean }[] = activeRoles.map(
      (r) => ({ value: r.ROLE_ID, label: r.ROLE_NAME })
    );
    if (selectedRole && selectedRole.USEYN !== 'y') {
      options.push({
        value: selectedRole.ROLE_ID,
        label: `${selectedRole.ROLE_NAME} (삭제됨)`,
        disabled: true,
      });
    }
    return options;
  }, [activeRoles, selectedRole]);

  const roleSummaryText = useMemo(() => {
    if (!selectedRole || selectedRole.USEYN !== 'y') return null;
    const summary = summarizeRolePerms(selectedRole, roleMenus);
    if (summary.isSystem) return '모든 화면';
    return `조회 가능 화면 ${summary.readableCount}개 · 개인정보 화면 ${summary.hasPrivacy ? '포함' : '미포함'}`;
  }, [selectedRole, roleMenus]);

  const updateField = <K extends AdminFormField>(field: K, nextValue: AdminFormValues[K]) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    setErrors((prev) => {
      const clearPwConfirm = field === 'password' && Boolean(prev.passwordConfirm);
      const clearRoleOnUseN = field === 'useYn' && nextValue === 'n' && Boolean(prev.roleId);
      if (!prev[field] && !clearPwConfirm && !clearRoleOnUseN) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      if (clearPwConfirm) {
        delete next.passwordConfirm;
      }
      if (clearRoleOnUseN) {
        delete next.roleId;
      }
      return next;
    });
    saveState.reset();
  };

  const focusFirstError = (nextErrors: AdminFormErrors) => {
    const order: AdminFormField[] = [
      'adminId',
      'adminName',
      'email',
      'password',
      'passwordConfirm',
      'roleId',
      'useYn',
    ];
    const first = order.find((k) => Boolean(nextErrors[k]));
    if (!first) return;

    if (first === 'adminId') {
      adminIdRef.current?.focus();
      adminIdRef.current?.input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (first === 'adminName') {
      adminNameRef.current?.focus();
      adminNameRef.current?.input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (first === 'email') {
      emailRef.current?.focus();
      emailRef.current?.input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (first === 'password') {
      passwordRef.current?.focus();
      passwordRef.current?.input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (first === 'passwordConfirm') {
      passwordConfirmRef.current?.focus();
      passwordConfirmRef.current?.input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (first === 'roleId') {
      roleRef.current?.focus();
      roleWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (first === 'useYn') {
      useYnWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleSave = () => {
    if (!canEdit) return;

    const nextErrors: AdminFormErrors = {};
    const rawId = values.adminId;
    const trimmedName = values.adminName.trim();
    const trimmedEmail = values.email.trim();
    const pw = values.password;
    const pwConfirm = values.passwordConfirm;

    // 1. 아이디 (신규 필수)
    if (mode === 'create') {
      if (!rawId.trim()) {
        nextErrors.adminId = requiredMsg('아이디', 'input');
      } else if (!ADMIN_ID_REGEX.test(rawId)) {
        nextErrors.adminId = formatMsg('아이디', '영문 소문자·숫자 4~20자');
      } else if (admins.some((a) => a.ADMIN_ID === rawId)) {
        nextErrors.adminId = dupMsg('아이디');
      }
    }

    // 2. 이름 (필수, 20자 이내)
    if (!trimmedName) {
      nextErrors.adminName = requiredMsg('이름', 'input');
    } else if (trimmedName.length > 20) {
      nextErrors.adminName = '이름은 20자 이내로 입력하세요.';
    }

    // 3. 이메일 (필수, 100자 이내, 형식, 대소문자 무시 중복 — D-16, Q-SYS-02)
    if (!trimmedEmail) {
      nextErrors.email = requiredMsg('이메일', 'input');
    } else if (trimmedEmail.length > 100) {
      nextErrors.email = '이메일은 100자 이내로 입력하세요.';
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      nextErrors.email = '이메일 형식이 맞지 않습니다.';
    } else {
      const lowerEmail = trimmedEmail.toLowerCase();
      const dupEmail = admins.some(
        (a) =>
          (mode === 'create' || a.ADMIN_ID !== adminId) &&
          a.EMAIL != null &&
          a.EMAIL.trim().toLowerCase() === lowerEmail
      );
      if (dupEmail) {
        nextErrors.email = '이미 있는 이메일입니다.';
      }
    }

    // 4. 비밀번호 (신규 필수, 8자 이상 + 영문·숫자 포함 / 수정 시 입력한 경우만)
    const hasPwInput = pw.length > 0;
    if (mode === 'create' && !hasPwInput) {
      nextErrors.password = requiredMsg('비밀번호', 'input');
    } else if (hasPwInput) {
      const validPw = pw.length >= 8 && /[A-Za-z]/.test(pw) && /[0-9]/.test(pw);
      if (!validPw) {
        nextErrors.password = '비밀번호는 8자 이상, 영문과 숫자를 함께 써야 합니다.';
      }
    }

    // 5. 비밀번호 확인 (비밀번호를 넣었으면 필수)
    if (hasPwInput) {
      if (!pwConfirm) {
        nextErrors.passwordConfirm = requiredMsg('비밀번호 확인', 'input');
      } else if (pwConfirm !== pw) {
        nextErrors.passwordConfirm = '비밀번호가 일치하지 않습니다.';
      }
    } else if (pwConfirm.length > 0) {
      nextErrors.passwordConfirm = '비밀번호가 일치하지 않습니다.';
    }

    // 6. 권한 (필수)
    const effectiveRoleId =
      mode === 'edit' && targetAdmin && (isSelf || isLastActiveSuper)
        ? targetAdmin.ROLE_ID
        : values.roleId;
    const effectiveUseYn: YN =
      mode === 'edit' && targetAdmin && (isSelf || isLastActiveSuper)
        ? targetAdmin.USEYN
        : values.useYn;

    if (!effectiveRoleId) {
      nextErrors.roleId = requiredMsg('권한', 'select');
    } else {
      const assignedRole = roles.find((r) => r.ROLE_ID === effectiveRoleId);
      if (assignedRole && assignedRole.USEYN !== 'y' && effectiveUseYn === 'y') {
        nextErrors.roleId = '삭제된 권한은 지정할 수 없습니다.';
      }
    }

    // D-12⑥ 방어 검사: 마지막 활성 최고관리자 보호
    if (
      mode === 'edit' &&
      isLastActiveSuper &&
      (!superRoleIds.has(effectiveRoleId) || effectiveUseYn !== 'y')
    ) {
      nextErrors.useYn = '최고관리자 계정이 최소 1개 있어야 합니다.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      saveState.setInvalid();
      focusFirstError(nextErrors);
      return;
    }

    // FK F-17 검사
    const roleExists = roles.some((r) => r.ROLE_ID === effectiveRoleId);
    if (!roleExists) {
      getMessageApi().error('연결할 대상을 찾을 수 없습니다.');
      saveState.setInvalid();
      return;
    }

    const db = useDb.getState();
    const nextSavedValues: AdminFormValues = {
      adminId: mode === 'create' ? rawId : (adminId ?? rawId),
      adminName: trimmedName,
      email: trimmedEmail,
      password: '',
      passwordConfirm: '',
      roleId: effectiveRoleId,
      useYn: effectiveUseYn,
    };

    if (mode === 'create') {
      db.insert('NWD_ADMIN', {
        ADMIN_ID: rawId,
        ADMIN_NAME: trimmedName,
        EMAIL: trimmedEmail,
        PASSWORD: pw,
        ROLE_ID: effectiveRoleId,
        USEYN: effectiveUseYn,
        LAST_LOGIN_AT: null,
      });
      setErrors({});
      setValues(nextSavedValues);
      setSavedSnapshot(nextSavedValues);
      saveState.setSaved();
      getMessageApi().success('관리자 계정을 등록했습니다.');
      onCreated(rawId);
    } else if (adminId) {
      const patch: Partial<NwdAdmin> = {
        ADMIN_NAME: trimmedName,
        EMAIL: trimmedEmail,
        ROLE_ID: effectiveRoleId,
        USEYN: effectiveUseYn,
      };
      if (hasPwInput) {
        patch.PASSWORD = pw;
      }
      db.update('NWD_ADMIN', adminId, patch);

      setErrors({});
      setValues(nextSavedValues);
      setSavedSnapshot(nextSavedValues);
      saveState.setSaved();
      getMessageApi().success('관리자 계정을 저장했습니다.');
    }
  };

  const handleCancel = async () => {
    if (isDirty) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    onBackToList();
  };

  const panelTitle = mode === 'create' ? '관리자 계정 등록' : '관리자 계정 수정';
  const protectionNotice = !canEdit
    ? null
    : isSelf
      ? '본인 계정은 바꿀 수 없습니다.'
      : isLastActiveSuper
        ? '최고관리자 계정이 최소 1개 있어야 합니다.'
        : null;

  return (
    <PagePanel title={panelTitle}>
      <Form component="div" disabled={!canEdit} className="sys-antd-form">
        <div className="sys-form-table">
          {/* 아이디 */}
          <div className="sys-form-row">
            <div className={`sys-form-th${mode === 'create' ? ' is-required' : ''}`}>
              <label htmlFor={idInputId}>아이디</label>
            </div>
            <div className="sys-form-td">
              <div className="sys-form-field">
                <div className="sys-form-inline">
                  <Input
                    ref={adminIdRef}
                    id={idInputId}
                    value={values.adminId}
                    disabled={!canEdit || mode === 'edit'}
                    status={errors.adminId ? 'error' : undefined}
                    onChange={(e) => updateField('adminId', e.target.value)}
                    placeholder={mode === 'create' ? '영문 소문자·숫자 4~20자' : undefined}
                    autoComplete="off"
                    className="sys-input-md"
                  />
                  {mode === 'edit' && (
                    <span className="sys-form-help">수정할 수 없습니다</span>
                  )}
                </div>
                {errors.adminId && (
                  <div className="sys-form-error" role="alert">
                    {errors.adminId}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 이름 */}
          <div className="sys-form-row">
            <div className="sys-form-th is-required">
              <label htmlFor={nameInputId}>이름</label>
            </div>
            <div className="sys-form-td">
              <div className="sys-form-field">
                <Input
                  ref={adminNameRef}
                  id={nameInputId}
                  value={values.adminName}
                  maxLength={20}
                  showCount
                  status={errors.adminName ? 'error' : undefined}
                  onChange={(e) => updateField('adminName', e.target.value)}
                  className="sys-input-md"
                />
                {errors.adminName && (
                  <div className="sys-form-error" role="alert">
                    {errors.adminName}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 이메일 */}
          <div className="sys-form-row">
            <div className="sys-form-th is-required">
              <label htmlFor={emailInputId}>이메일</label>
            </div>
            <div className="sys-form-td">
              <div className="sys-form-field">
                <Input
                  ref={emailRef}
                  id={emailInputId}
                  value={values.email}
                  maxLength={100}
                  showCount
                  status={errors.email ? 'error' : undefined}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="example@example.go.kr"
                  autoComplete="off"
                  className="sys-input-lg"
                />
                {errors.email && (
                  <div className="sys-form-error" role="alert">
                    {errors.email}
                  </div>
                )}
                <div className="sys-form-help">
                  로그인할 때 이 주소로 인증번호를 보냅니다. 바꾸면 다음 로그인부터 새 주소로 보냅니다.
                </div>
              </div>
            </div>
          </div>

          {/* 비밀번호 */}
          <div className="sys-form-row">
            <div className={`sys-form-th${mode === 'create' ? ' is-required' : ''}`}>
              <label htmlFor={pwInputId}>비밀번호</label>
            </div>
            <div className="sys-form-td">
              <div className="sys-form-field">
                <Input.Password
                  ref={passwordRef}
                  id={pwInputId}
                  value={values.password}
                  status={errors.password ? 'error' : undefined}
                  onChange={(e) => updateField('password', e.target.value)}
                  placeholder={mode === 'edit' ? '바꿀 때만 입력' : '8자 이상, 영문·숫자 포함'}
                  autoComplete="new-password"
                  className="sys-input-md"
                />
                {errors.password && (
                  <div className="sys-form-error" role="alert">
                    {errors.password}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 비밀번호 확인 */}
          <div className="sys-form-row">
            <div className="sys-form-th">
              <label htmlFor={pwConfirmInputId}>비밀번호 확인</label>
            </div>
            <div className="sys-form-td">
              <div className="sys-form-field">
                <Input.Password
                  ref={passwordConfirmRef}
                  id={pwConfirmInputId}
                  value={values.passwordConfirm}
                  status={errors.passwordConfirm ? 'error' : undefined}
                  onChange={(e) => updateField('passwordConfirm', e.target.value)}
                  autoComplete="new-password"
                  className="sys-input-md"
                />
                {errors.passwordConfirm && (
                  <div className="sys-form-error" role="alert">
                    {errors.passwordConfirm}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 권한 */}
          <div className="sys-form-row">
            <div className="sys-form-th is-required">
              <label htmlFor={roleSelectId}>권한</label>
            </div>
            <div className="sys-form-td" ref={roleWrapRef}>
              <div className="sys-form-field">
                <Select
                  ref={roleRef}
                  id={roleSelectId}
                  aria-label="권한"
                  placeholder="선택"
                  value={values.roleId || undefined}
                  options={roleSelectOptions}
                  disabled={roleUseYnLocked}
                  status={errors.roleId ? 'error' : undefined}
                  onChange={(val) => updateField('roleId', val)}
                  className="sys-input-md"
                />
                {roleSummaryText && (
                  <div className="sys-form-help">{roleSummaryText}</div>
                )}
                {errors.roleId && (
                  <div className="sys-form-error" role="alert">
                    {errors.roleId}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 사용여부 */}
          <div className="sys-form-row">
            <div className="sys-form-th is-required">
              <label htmlFor={useYnInputId}>사용여부</label>
            </div>
            <div className="sys-form-td" ref={useYnWrapRef}>
              <div className="sys-form-field">
                <div className="sys-form-inline">
                  <YnRadio
                    id={useYnInputId}
                    aria-label="사용여부"
                    value={values.useYn}
                    onChange={(val) => updateField('useYn', val)}
                    disabled={roleUseYnLocked}
                  />
                  <span className="sys-form-help">N이면 로그인할 수 없습니다.</span>
                  {protectionNotice && (
                    <span className="sys-form-protect-note">{protectionNotice}</span>
                  )}
                </div>
                {errors.useYn && (
                  <div className="sys-form-error" role="alert">
                    {errors.useYn}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </Form>

      <div className="sys-proto-notice">
        프로토타입은 비밀번호를 브라우저에 그대로 저장합니다. 실제 개발에서는 해시 저장·로그인 실패 잠금·접속 기록이 필요합니다.
      </div>

      <FormFooter>
        <Button onClick={() => void handleCancel()}>취소</Button>
        {canEdit && <SaveButton state={saveState.state} onClick={handleSave} />}
      </FormFooter>
    </PagePanel>
  );
}
