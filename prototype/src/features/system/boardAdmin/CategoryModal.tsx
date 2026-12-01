import { CloseOutlined } from '@ant-design/icons';
import { Button, Input, InputNumber, Modal, type InputRef } from 'antd';
import type { InputNumberRef } from 'rc-input-number';
import { useEffect, useId, useRef, useState } from 'react';
import { confirmUnsaved } from '../../../app/unsaved';
import { YnRadio } from '../../../components/YnRadio';
import type { YN } from '../../../data/types';
import { formatMsg, requiredMsg } from '../../../lib/messages';

const MAX_KR_LEN = 20;
const MAX_FOREIGN_LEN = 30;
const MIN_SORT_ORDER = 1;
const MAX_SORT_ORDER = 999;

export type CategoryDraft = {
  localKey: string;
  CATEGORY_ID: string | null;
  CATEGORY_NAME_KR: string;
  CATEGORY_NAME_EN: string | null;
  CATEGORY_NAME_JP: string | null;
  CATEGORY_NAME_CN: string | null;
  CATEGORY_NAME_ZH: string | null;
  SORT_ORDER: number;
  USEYN: YN;
};

type CategoryFormValues = {
  nameKr: string;
  nameEn: string;
  nameJp: string;
  nameCn: string;
  nameZh: string;
  sortOrder: number | null;
  useYn: YN;
};

type CategoryFormField = 'nameKr' | 'sortOrder';
type CategoryFormErrors = Partial<Record<CategoryFormField, string>>;

function computeDefaultSortOrder(categories: readonly CategoryDraft[]): number {
  const maxOrder = categories.reduce((max, c) => Math.max(max, c.SORT_ORDER), 0);
  return Math.min(MAX_SORT_ORDER, maxOrder + 1);
}

function buildInitialValues(
  mode: 'create' | 'edit',
  category: CategoryDraft | null,
  defaultSortOrder: number
): CategoryFormValues {
  if (mode === 'edit' && category) {
    return {
      nameKr: category.CATEGORY_NAME_KR,
      nameEn: category.CATEGORY_NAME_EN ?? '',
      nameJp: category.CATEGORY_NAME_JP ?? '',
      nameCn: category.CATEGORY_NAME_CN ?? '',
      nameZh: category.CATEGORY_NAME_ZH ?? '',
      sortOrder: category.SORT_ORDER,
      useYn: category.USEYN,
    };
  }
  return {
    nameKr: '',
    nameEn: '',
    nameJp: '',
    nameCn: '',
    nameZh: '',
    sortOrder: defaultSortOrder,
    useYn: 'y',
  };
}

function isSameValues(a: CategoryFormValues, b: CategoryFormValues): boolean {
  return (
    a.nameKr === b.nameKr &&
    a.nameEn === b.nameEn &&
    a.nameJp === b.nameJp &&
    a.nameCn === b.nameCn &&
    a.nameZh === b.nameZh &&
    a.sortOrder === b.sortOrder &&
    a.useYn === b.useYn
  );
}

export type CategoryModalProps = {
  open: boolean;
  mode: 'create' | 'edit';
  useMultilang: boolean;
  category: CategoryDraft | null;
  existingCategories: readonly CategoryDraft[];
  onClose: () => void;
  onConfirm: (draft: CategoryDraft) => void;
};

/**
 * BRD-02-P01 분류 입력 팝업 (기획서 6.18절, brd.html BRD-02-P01)
 * - [확인]은 BRD-02 분류 표에만 반영, 실제 저장은 BRD-02 [저장]
 */
export function CategoryModal({
  open,
  mode,
  useMultilang,
  category,
  existingCategories,
  onClose,
  onConfirm,
}: CategoryModalProps) {
  const [values, setValues] = useState<CategoryFormValues>(() =>
    buildInitialValues(mode, category, computeDefaultSortOrder(existingCategories))
  );
  const [initialValues, setInitialValues] = useState<CategoryFormValues>(() =>
    buildInitialValues(mode, category, computeDefaultSortOrder(existingCategories))
  );
  const [errors, setErrors] = useState<CategoryFormErrors>({});

  const nameKrId = useId();
  const nameEnId = useId();
  const nameJpId = useId();
  const nameCnId = useId();
  const nameZhId = useId();
  const sortOrderId = useId();
  const useYnId = useId();

  const nameKrRef = useRef<InputRef>(null);
  const sortOrderRef = useRef<InputNumberRef>(null);
  const prevOpenRef = useRef(false);
  const confirmingCloseRef = useRef(false);

  useEffect(() => {
    if (open && !prevOpenRef.current) {
      const defaultSort = computeDefaultSortOrder(existingCategories);
      const nextInitial = buildInitialValues(mode, category, defaultSort);
      setValues(nextInitial);
      setInitialValues(nextInitial);
      setErrors({});
    }
    prevOpenRef.current = open;
  }, [open, mode, category, existingCategories]);

  const isDirty = open && !isSameValues(values, initialValues);

  const updateField = <K extends keyof CategoryFormValues>(
    field: K,
    nextValue: CategoryFormValues[K]
  ) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    if (field === 'nameKr' || field === 'sortOrder') {
      const errField: CategoryFormField = field;
      setErrors((prev) => {
        if (!prev[errField]) return prev;
        const next = { ...prev };
        delete next[errField];
        return next;
      });
    }
  };

  const focusFirstError = (nextErrors: CategoryFormErrors) => {
    if (nextErrors.nameKr) {
      nameKrRef.current?.focus();
      nameKrRef.current?.input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
    onClose();
  };

  const handleConfirm = () => {
    const nextErrors: CategoryFormErrors = {};
    const trimmedKr = values.nameKr.trim();

    if (!trimmedKr) {
      nextErrors.nameKr = '분류명(국문)을 입력하세요.';
    } else if (trimmedKr.length > MAX_KR_LEN) {
      nextErrors.nameKr = `분류명(국문)은 ${MAX_KR_LEN}자 이내로 입력하세요.`;
    } else if (values.useYn === 'y') {
      const duplicate = existingCategories.some(
        (c) =>
          c.USEYN === 'y' &&
          (mode === 'create' || c.localKey !== category?.localKey) &&
          c.CATEGORY_NAME_KR.trim() === trimmedKr
      );
      if (duplicate) {
        nextErrors.nameKr = '이미 있는 분류명입니다.';
      }
    }

    const sortOrder = values.sortOrder;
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
      focusFirstError(nextErrors);
      return;
    }

    const trimOrNull = (s: string) => {
      const t = s.trim();
      return t ? t : null;
    };

    const nextDraft: CategoryDraft = {
      localKey:
        mode === 'edit' && category
          ? category.localKey
          : `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      CATEGORY_ID: mode === 'edit' && category ? category.CATEGORY_ID : null,
      CATEGORY_NAME_KR: trimmedKr,
      CATEGORY_NAME_EN: useMultilang
        ? trimOrNull(values.nameEn)
        : (category?.CATEGORY_NAME_EN ?? null),
      CATEGORY_NAME_JP: useMultilang
        ? trimOrNull(values.nameJp)
        : (category?.CATEGORY_NAME_JP ?? null),
      CATEGORY_NAME_CN: useMultilang
        ? trimOrNull(values.nameCn)
        : (category?.CATEGORY_NAME_CN ?? null),
      CATEGORY_NAME_ZH: useMultilang
        ? trimOrNull(values.nameZh)
        : (category?.CATEGORY_NAME_ZH ?? null),
      SORT_ORDER: sortOrder as number,
      USEYN: values.useYn,
    };

    setErrors({});
    onConfirm(nextDraft);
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

  return (
    <Modal
      open={open}
      title={mode === 'create' ? '분류 등록' : '분류 수정'}
      onCancel={() => void handleRequestClose()}
      closable={{ 'aria-label': '닫기' }}
      closeIcon={<CloseOutlined aria-label="닫기" />}
      centered
      width={480}
      destroyOnHidden
      footer={
        <div className="modal-footer-right">
          <Button onClick={() => void handleRequestClose()}>취소</Button>
          <Button type="primary" onClick={handleConfirm}>
            확인
          </Button>
        </div>
      }
    >
      <div className="code-modal-body">
        <div className="code-modal-field">
          <label htmlFor={nameKrId} className="code-modal-label is-required">
            분류명(국문)
          </label>
          <Input
            ref={nameKrRef}
            id={nameKrId}
            value={values.nameKr}
            maxLength={MAX_KR_LEN}
            showCount
            status={errors.nameKr ? 'error' : undefined}
            onChange={(e) => updateField('nameKr', e.target.value.slice(0, MAX_KR_LEN))}
          />
          {errors.nameKr && (
            <div className="field-error-text" role="alert">
              {errors.nameKr}
            </div>
          )}
        </div>

        {useMultilang && (
          <div className="code-modal-field">
            <span className="code-modal-label">외국어 분류명</span>
            <div className="brd-cat-lang-grid">
              <div className="brd-cat-lang-item">
                <label htmlFor={nameEnId} className="brd-cat-lang-code">
                  EN
                </label>
                <Input
                  id={nameEnId}
                  value={values.nameEn}
                  maxLength={MAX_FOREIGN_LEN}
                  onChange={(e) =>
                    updateField('nameEn', e.target.value.slice(0, MAX_FOREIGN_LEN))
                  }
                />
              </div>
              <div className="brd-cat-lang-item">
                <label htmlFor={nameJpId} className="brd-cat-lang-code">
                  JP
                </label>
                <Input
                  id={nameJpId}
                  value={values.nameJp}
                  maxLength={MAX_FOREIGN_LEN}
                  onChange={(e) =>
                    updateField('nameJp', e.target.value.slice(0, MAX_FOREIGN_LEN))
                  }
                />
              </div>
              <div className="brd-cat-lang-item">
                <label htmlFor={nameCnId} className="brd-cat-lang-code">
                  ZH_CN
                </label>
                <Input
                  id={nameCnId}
                  value={values.nameCn}
                  maxLength={MAX_FOREIGN_LEN}
                  onChange={(e) =>
                    updateField('nameCn', e.target.value.slice(0, MAX_FOREIGN_LEN))
                  }
                />
              </div>
              <div className="brd-cat-lang-item">
                <label htmlFor={nameZhId} className="brd-cat-lang-code">
                  ZH_TW
                </label>
                <Input
                  id={nameZhId}
                  value={values.nameZh}
                  maxLength={MAX_FOREIGN_LEN}
                  onChange={(e) =>
                    updateField('nameZh', e.target.value.slice(0, MAX_FOREIGN_LEN))
                  }
                />
              </div>
            </div>
            <div className="sys-form-help">
              비워 두면 그 언어 앱에는 국문 분류명이 보입니다.
            </div>
          </div>
        )}

        <div className="code-modal-field">
          <label htmlFor={sortOrderId} className="code-modal-label is-required">
            정렬순서
          </label>
          <div>
            <InputNumber<number>
              ref={sortOrderRef}
              id={sortOrderId}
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
          <label htmlFor={useYnId} className="code-modal-label is-required">
            사용여부
          </label>
          <div>
            <YnRadio
              id={useYnId}
              aria-label="사용여부"
              value={values.useYn}
              onChange={(val) => updateField('useYn', val)}
            />
          </div>
          <div className="sys-form-help">
            N이면 새 게시글에서 고를 수 없습니다. 이미 고른 글에는 그대로 보입니다.
          </div>
        </div>
      </div>
    </Modal>
  );
}
