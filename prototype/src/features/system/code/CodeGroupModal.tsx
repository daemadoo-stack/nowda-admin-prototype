import { CloseOutlined } from '@ant-design/icons';
import { Button, Input, Modal, type InputRef } from 'antd';
import type { TextAreaRef } from 'antd/es/input/TextArea';
import { useEffect, useId, useRef, useState } from 'react';
import { confirmUnsaved, getMessageApi } from '../../../app/unsaved';
import { SaveButton, useSaveState } from '../../../components/SaveButton';
import { YnRadio } from '../../../components/YnRadio';
import { useDb } from '../../../data/db';
import type { NwdCodeGroup, YN } from '../../../data/types';
import { dupMsg, formatMsg, requiredMsg } from '../../../lib/messages';

const GROUP_ID_REGEX = /^[A-Za-z][A-Za-z0-9]{1,29}$/;
const MAX_GROUP_NAME_LEN = 50;
const MAX_DESC_LEN = 200;

type CodeGroupFormValues = {
  groupId: string;
  groupName: string;
  description: string;
  useYn: YN;
};

type CodeGroupFormField = keyof CodeGroupFormValues;
type CodeGroupFormErrors = Partial<Record<CodeGroupFormField, string>>;

function buildInitialValues(
  mode: 'create' | 'edit',
  group: NwdCodeGroup | null
): CodeGroupFormValues {
  if (mode === 'edit' && group) {
    return {
      groupId: group.GROUP_ID,
      groupName: group.GROUP_NAME,
      description: group.DESCRIPTION ?? '',
      useYn: group.USEYN,
    };
  }
  return {
    groupId: '',
    groupName: '',
    description: '',
    useYn: 'y',
  };
}

function isSameValues(a: CodeGroupFormValues, b: CodeGroupFormValues): boolean {
  return (
    a.groupId === b.groupId &&
    a.groupName === b.groupName &&
    a.description === b.description &&
    a.useYn === b.useYn
  );
}

export type CodeGroupModalProps = {
  open: boolean;
  mode: 'create' | 'edit';
  group: NwdCodeGroup | null;
  onClose: () => void;
  onSaved: (groupId: string, mode: 'create' | 'edit') => void;
  onDirtyChange?: (dirty: boolean) => void;
};

/**
 * SYS-05-P01 코드 그룹 입력 팝업 (기획서 6.13절, sys.html SYS-05-P01)
 */
export function CodeGroupModal({
  open,
  mode,
  group,
  onClose,
  onSaved,
  onDirtyChange,
}: CodeGroupModalProps) {
  const groups = useDb((s) => s.tables.NWD_CODE_GROUP);

  const [values, setValues] = useState<CodeGroupFormValues>(() =>
    buildInitialValues(mode, group)
  );
  const [initialValues, setInitialValues] = useState<CodeGroupFormValues>(() =>
    buildInitialValues(mode, group)
  );
  const [errors, setErrors] = useState<CodeGroupFormErrors>({});
  const { state: saveBtnState, setInvalid: setSaveInvalid, reset: resetSaveState } = useSaveState();

  const groupIdInputId = useId();
  const groupNameInputId = useId();
  const descInputId = useId();
  const useYnInputId = useId();

  const groupIdRef = useRef<InputRef>(null);
  const groupNameRef = useRef<InputRef>(null);
  const descRef = useRef<TextAreaRef>(null);
  const prevOpenRef = useRef(false);
  const confirmingCloseRef = useRef(false);

  const isSystemGroup = mode === 'edit' && group?.SYSTEM_YN === 'y';

  useEffect(() => {
    if (open && !prevOpenRef.current) {
      const nextInitial = buildInitialValues(mode, group);
      setValues(nextInitial);
      setInitialValues(nextInitial);
      setErrors({});
      resetSaveState();
    }
    prevOpenRef.current = open;
  }, [open, mode, group, resetSaveState]);

  const isDirty = open && !isSameValues(values, initialValues);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  const updateField = <K extends CodeGroupFormField>(
    field: K,
    nextValue: CodeGroupFormValues[K]
  ) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    resetSaveState();
  };

  const focusFirstError = (nextErrors: CodeGroupFormErrors) => {
    if (nextErrors.groupId) {
      groupIdRef.current?.focus();
      groupIdRef.current?.input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (nextErrors.groupName) {
      groupNameRef.current?.focus();
      groupNameRef.current?.input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (nextErrors.description) {
      descRef.current?.focus();
      descRef.current?.resizableTextArea?.textArea?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  };

  const handleRequestClose = async () => {
    if (confirmingCloseRef.current) return;
    if (isDirty) {
      confirmingCloseRef.current = true;
      try {
        const ok = await confirmUnsaved('close');
        if (!ok) return;
      } finally {
        confirmingCloseRef.current = false;
      }
    }
    setValues(initialValues);
    setErrors({});
    resetSaveState();
    onDirtyChange?.(false);
    onClose();
  };

  const handleSave = () => {
    const nextErrors: CodeGroupFormErrors = {};
    const rawGroupId = values.groupId;
    const trimmedName = values.groupName.trim();
    const trimmedDesc = values.description.trim();

    if (mode === 'create') {
      if (!rawGroupId.trim()) {
        nextErrors.groupId = requiredMsg('그룹 ID', 'input');
      } else if (!GROUP_ID_REGEX.test(rawGroupId)) {
        nextErrors.groupId = formatMsg('그룹 ID', '영문으로 시작하는 영문·숫자 2~30자');
      } else if (groups.some((g) => g.GROUP_ID === rawGroupId)) {
        nextErrors.groupId = dupMsg('그룹 ID');
      }
    }

    if (!trimmedName) {
      nextErrors.groupName = requiredMsg('그룹명', 'input');
    } else if (trimmedName.length > MAX_GROUP_NAME_LEN) {
      nextErrors.groupName = `그룹명은 ${MAX_GROUP_NAME_LEN}자 이내로 입력하세요.`;
    }

    if (trimmedDesc.length > MAX_DESC_LEN) {
      nextErrors.description = `설명은 ${MAX_DESC_LEN}자 이내로 입력하세요.`;
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setSaveInvalid();
      focusFirstError(nextErrors);
      return;
    }

    const db = useDb.getState();
    let savedGroupId: string;

    if (mode === 'create') {
      db.insert('NWD_CODE_GROUP', {
        GROUP_ID: rawGroupId,
        GROUP_NAME: trimmedName,
        DESCRIPTION: trimmedDesc || null,
        SYSTEM_YN: 'n',
        USEYN: values.useYn,
      });
      savedGroupId = rawGroupId;
    } else {
      if (!group) return;
      db.update('NWD_CODE_GROUP', group.GROUP_ID, {
        GROUP_NAME: trimmedName,
        DESCRIPTION: trimmedDesc || null,
        USEYN: isSystemGroup ? group.USEYN : values.useYn,
      });
      savedGroupId = group.GROUP_ID;
    }

    getMessageApi().success('코드 그룹을 저장했습니다.');
    setValues(initialValues);
    setErrors({});
    resetSaveState();
    onDirtyChange?.(false);
    onSaved(savedGroupId, mode);
    onClose();
  };

  const modalTitle = mode === 'create' ? '코드 그룹 등록' : '코드 그룹 수정';

  return (
    <Modal
      open={open}
      title={modalTitle}
      onCancel={() => void handleRequestClose()}
      closable={{ 'aria-label': '닫기' }}
      closeIcon={<CloseOutlined aria-label="닫기" />}
      centered
      width={480}
      destroyOnHidden
      footer={
        <div className="modal-footer-right">
          <Button onClick={() => void handleRequestClose()}>닫기</Button>
          <SaveButton state={saveBtnState} onClick={handleSave} />
        </div>
      }
    >
      <div className="code-modal-body">
        <div className="code-modal-field">
          <label
            htmlFor={groupIdInputId}
            className={
              mode === 'create'
                ? 'code-modal-label is-required'
                : 'code-modal-label'
            }
          >
            그룹 ID
          </label>
          <Input
            ref={groupIdRef}
            id={groupIdInputId}
            value={values.groupId}
            disabled={mode === 'edit'}
            readOnly={mode === 'edit'}
            status={errors.groupId ? 'error' : undefined}
            onChange={(e) => updateField('groupId', e.target.value)}
            placeholder={
              mode === 'create'
                ? '영문으로 시작하는 영문·숫자 2~30자'
                : undefined
            }
            autoComplete="off"
            className={mode === 'edit' ? 'mono-text' : undefined}
          />
          {errors.groupId && (
            <div className="field-error-text" role="alert">
              {errors.groupId}
            </div>
          )}
        </div>

        <div className="code-modal-field">
          <label htmlFor={groupNameInputId} className="code-modal-label is-required">
            그룹명
          </label>
          <Input
            ref={groupNameRef}
            id={groupNameInputId}
            value={values.groupName}
            maxLength={MAX_GROUP_NAME_LEN}
            showCount
            status={errors.groupName ? 'error' : undefined}
            onChange={(e) =>
              updateField('groupName', e.target.value.slice(0, MAX_GROUP_NAME_LEN))
            }
          />
          {errors.groupName && (
            <div className="field-error-text" role="alert">
              {errors.groupName}
            </div>
          )}
        </div>

        <div className="code-modal-field">
          <label htmlFor={descInputId} className="code-modal-label">
            설명
          </label>
          <Input.TextArea
            ref={descRef}
            id={descInputId}
            rows={3}
            value={values.description}
            maxLength={MAX_DESC_LEN}
            showCount
            status={errors.description ? 'error' : undefined}
            onChange={(e) =>
              updateField('description', e.target.value.slice(0, MAX_DESC_LEN))
            }
          />
          {errors.description && (
            <div className="field-error-text" role="alert">
              {errors.description}
            </div>
          )}
        </div>

        <div className="code-modal-field">
          <label htmlFor={useYnInputId} className="code-modal-label is-required">
            사용여부
          </label>
          <div>
            <YnRadio
              id={useYnInputId}
              aria-label="사용여부"
              value={values.useYn}
              onChange={(val) => updateField('useYn', val)}
              disabled={isSystemGroup}
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}
