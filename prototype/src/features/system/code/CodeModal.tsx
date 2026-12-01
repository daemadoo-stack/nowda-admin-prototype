import { CloseOutlined } from '@ant-design/icons';
import { Button, Input, InputNumber, Modal, type InputRef } from 'antd';
import type { InputNumberRef } from 'rc-input-number';
import { useEffect, useId, useRef, useState } from 'react';
import { confirmUnsaved, getMessageApi } from '../../../app/unsaved';
import { SaveButton, useSaveState } from '../../../components/SaveButton';
import { YnRadio } from '../../../components/YnRadio';
import { useDb } from '../../../data/db';
import { pkOf } from '../../../data/tableMeta';
import type { NwdCode, NwdCodeGroup, YN } from '../../../data/types';
import { dupMsg, formatMsg, requiredMsg } from '../../../lib/messages';

const CODE_REGEX = /^[A-Za-z0-9_]{1,30}$/;
const MAX_CODE_NAME_LEN = 50;
const MIN_SORT_ORDER = 1;
const MAX_SORT_ORDER = 999;

type CodeFormValues = {
  code: string;
  codeName: string;
  sortOrder: number | null;
  useYn: YN;
};

type CodeFormField = keyof CodeFormValues;
type CodeFormErrors = Partial<Record<CodeFormField, string>>;

function computeDefaultSortOrder(codes: NwdCode[], groupId: string | undefined): number {
  if (!groupId) return 1;
  const maxOrder = codes
    .filter((c) => c.GROUP_ID === groupId)
    .reduce((max, c) => Math.max(max, c.SORT_ORDER), 0);
  return Math.min(MAX_SORT_ORDER, maxOrder + 1);
}

function buildInitialValues(
  mode: 'create' | 'edit',
  code: NwdCode | null,
  defaultSortOrder: number
): CodeFormValues {
  if (mode === 'edit' && code) {
    return {
      code: code.CODE,
      codeName: code.CODE_NAME,
      sortOrder: code.SORT_ORDER,
      useYn: code.USEYN,
    };
  }
  return {
    code: '',
    codeName: '',
    sortOrder: defaultSortOrder,
    useYn: 'y',
  };
}

function isSameValues(a: CodeFormValues, b: CodeFormValues): boolean {
  return (
    a.code === b.code &&
    a.codeName === b.codeName &&
    a.sortOrder === b.sortOrder &&
    a.useYn === b.useYn
  );
}

export type CodeModalProps = {
  open: boolean;
  mode: 'create' | 'edit';
  group: NwdCodeGroup | null;
  code: NwdCode | null;
  onClose: () => void;
  onSaved?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
};

/**
 * SYS-05-P02 코드 입력 팝업 (기획서 6.13절, sys.html SYS-05-P02)
 */
export function CodeModal({
  open,
  mode,
  group,
  code,
  onClose,
  onSaved,
  onDirtyChange,
}: CodeModalProps) {
  const codes = useDb((s) => s.tables.NWD_CODE);

  const [values, setValues] = useState<CodeFormValues>(() =>
    buildInitialValues(mode, code, computeDefaultSortOrder(codes, group?.GROUP_ID))
  );
  const [initialValues, setInitialValues] = useState<CodeFormValues>(() =>
    buildInitialValues(mode, code, computeDefaultSortOrder(codes, group?.GROUP_ID))
  );
  const [errors, setErrors] = useState<CodeFormErrors>({});
  const { state: saveBtnState, setInvalid: setSaveInvalid, reset: resetSaveState } = useSaveState();

  const codeInputId = useId();
  const codeNameInputId = useId();
  const sortOrderInputId = useId();
  const useYnInputId = useId();

  const codeRef = useRef<InputRef>(null);
  const codeNameRef = useRef<InputRef>(null);
  const sortOrderRef = useRef<InputNumberRef>(null);
  const prevOpenRef = useRef(false);
  const confirmingCloseRef = useRef(false);

  const isSystemGroup = group?.SYSTEM_YN === 'y';

  useEffect(() => {
    if (open && !prevOpenRef.current) {
      const defaultSort = computeDefaultSortOrder(
        useDb.getState().tables.NWD_CODE,
        group?.GROUP_ID
      );
      const nextInitial = buildInitialValues(mode, code, defaultSort);
      setValues(nextInitial);
      setInitialValues(nextInitial);
      setErrors({});
      resetSaveState();
    }
    prevOpenRef.current = open;
  }, [open, mode, group, code, resetSaveState]);

  const isDirty = open && !isSameValues(values, initialValues);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  const updateField = <K extends CodeFormField>(
    field: K,
    nextValue: CodeFormValues[K]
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

  const focusFirstError = (nextErrors: CodeFormErrors) => {
    if (nextErrors.code) {
      codeRef.current?.focus();
      codeRef.current?.input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (nextErrors.codeName) {
      codeNameRef.current?.focus();
      codeNameRef.current?.input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (nextErrors.sortOrder) {
      sortOrderRef.current?.focus();
      (sortOrderRef.current?.nativeElement ?? sortOrderRef.current)?.scrollIntoView?.({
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
    if (!group) return;
    if (mode === 'create' && isSystemGroup) return;

    const nextErrors: CodeFormErrors = {};
    const rawCode = values.code;
    const trimmedName = values.codeName.trim();
    const sortOrder = values.sortOrder;

    if (mode === 'create') {
      if (!rawCode.trim()) {
        nextErrors.code = requiredMsg('코드', 'input');
      } else if (!CODE_REGEX.test(rawCode)) {
        nextErrors.code = formatMsg('코드', '영문·숫자·밑줄 1~30자');
      } else if (
        codes.some((c) => c.GROUP_ID === group.GROUP_ID && c.CODE === rawCode)
      ) {
        nextErrors.code = dupMsg('코드');
      }
    }

    if (!trimmedName) {
      nextErrors.codeName = requiredMsg('코드명', 'input');
    } else if (trimmedName.length > MAX_CODE_NAME_LEN) {
      nextErrors.codeName = `코드명은 ${MAX_CODE_NAME_LEN}자 이내로 입력하세요.`;
    }

    if (sortOrder == null) {
      nextErrors.sortOrder = requiredMsg('정렬순서', 'input');
    } else if (
      !Number.isInteger(sortOrder) ||
      sortOrder < MIN_SORT_ORDER ||
      sortOrder > MAX_SORT_ORDER
    ) {
      nextErrors.sortOrder = formatMsg('정렬순서', '1~999 정수');
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setSaveInvalid();
      focusFirstError(nextErrors);
      return;
    }

    const db = useDb.getState();

    if (mode === 'create') {
      db.insert('NWD_CODE', {
        GROUP_ID: group.GROUP_ID,
        CODE: rawCode,
        CODE_NAME: trimmedName,
        SORT_ORDER: sortOrder as number,
        USEYN: values.useYn,
      });
    } else {
      if (!code) return;
      db.update('NWD_CODE', pkOf('NWD_CODE', code), {
        CODE_NAME: trimmedName,
        SORT_ORDER: sortOrder as number,
        USEYN: isSystemGroup ? code.USEYN : values.useYn,
      });
    }

    getMessageApi().success('코드를 저장했습니다.');
    setValues(initialValues);
    setErrors({});
    resetSaveState();
    onDirtyChange?.(false);
    onSaved?.();
    onClose();
  };

  const handleSortOrderKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing) return;
    if (e.key.length > 1) return;
    if (!/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      return;
    }
    const input = e.currentTarget;
    const cur = input.value;
    const start = input.selectionStart ?? cur.length;
    const end = input.selectionEnd ?? cur.length;
    const nextStr = cur.slice(0, start) + e.key + cur.slice(end);
    if (nextStr.startsWith('0') || nextStr.length > 3) {
      e.preventDefault();
    }
  };

  const modalTitle = mode === 'create' ? '코드 등록' : '코드 수정';

  return (
    <Modal
      open={open}
      title={modalTitle}
      onCancel={() => void handleRequestClose()}
      closable={{ 'aria-label': '닫기' }}
      closeIcon={<CloseOutlined aria-label="닫기" />}
      centered
      width={440}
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
            htmlFor={codeInputId}
            className={
              mode === 'create'
                ? 'code-modal-label is-required'
                : 'code-modal-label'
            }
          >
            코드
          </label>
          <Input
            ref={codeRef}
            id={codeInputId}
            value={values.code}
            disabled={mode === 'edit'}
            readOnly={mode === 'edit'}
            status={errors.code ? 'error' : undefined}
            onChange={(e) => updateField('code', e.target.value)}
            placeholder={
              mode === 'create' ? '영문·숫자·밑줄 1~30자' : undefined
            }
            autoComplete="off"
            className={mode === 'edit' ? 'mono-text' : undefined}
          />
          {errors.code && (
            <div className="field-error-text" role="alert">
              {errors.code}
            </div>
          )}
        </div>

        <div className="code-modal-field">
          <label htmlFor={codeNameInputId} className="code-modal-label is-required">
            코드명
          </label>
          <Input
            ref={codeNameRef}
            id={codeNameInputId}
            value={values.codeName}
            maxLength={MAX_CODE_NAME_LEN}
            showCount
            status={errors.codeName ? 'error' : undefined}
            onChange={(e) =>
              updateField('codeName', e.target.value.slice(0, MAX_CODE_NAME_LEN))
            }
          />
          {errors.codeName && (
            <div className="field-error-text" role="alert">
              {errors.codeName}
            </div>
          )}
        </div>

        <div className="code-modal-field">
          <label htmlFor={sortOrderInputId} className="code-modal-label is-required">
            정렬순서
          </label>
          <div>
            <InputNumber<number>
              ref={sortOrderRef}
              id={sortOrderInputId}
              min={MIN_SORT_ORDER}
              max={MAX_SORT_ORDER}
              maxLength={3}
              step={1}
              precision={0}
              changeOnWheel={false}
              value={values.sortOrder}
              status={errors.sortOrder ? 'error' : undefined}
              onKeyDown={handleSortOrderKeyDown}
              onChange={(val) => updateField('sortOrder', val)}
              style={{ width: 120 }}
            />
          </div>
          {errors.sortOrder && (
            <div className="field-error-text" role="alert">
              {errors.sortOrder}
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
