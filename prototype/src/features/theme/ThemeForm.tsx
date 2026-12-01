import { Button, Form, Input, Radio, type InputRef } from 'antd';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePerm } from '../../app/permission';
import {
  confirmUnsaved,
  getMessageApi,
  getModalApi,
  useUnsavedGuard,
} from '../../app/unsaved';
import { ByteLimitInput, byteLength, bytesHint } from '../../components/ByteLimitInput';
import { ContentSearchModal } from '../../components/ContentSearchModal';
import { FormFooter } from '../../components/FormFooter';
import { RecordIdRow } from '../../components/RecordIdRow';
import { SaveButton, useSaveState } from '../../components/SaveButton';
import { StoredImage } from '../../components/StoredImage';
import { YmdRangeInput, isYmdRangeReversed } from '../../components/YmdRangeInput';
import { YnRadio } from '../../components/YnRadio';
import { useDb } from '../../data/db';
import { codeName } from '../../data/selectors';
import type {
  LangCd,
  LinkTarget,
  MockVjContent,
  VjDgtThemeTravel,
  YN,
} from '../../data/types';
import { getLangInfo } from '../../lib/langs';
import { PERIOD_PAIR_MSG, requiredMsg } from '../../lib/messages';

type ThemeFormValues = {
  title: string;
  contentsId: string;
  linkTarget: LinkTarget;
  stday: string | null;
  fnsday: string | null;
  useYn: YN;
};

type ThemeFormErrorKey = 'title' | 'contentsId' | 'period';
type ThemeFormErrors = Partial<Record<ThemeFormErrorKey, string>>;

function buildInitialValues(
  theme: VjDgtThemeTravel | null,
  initialContentsId: string
): ThemeFormValues {
  if (!theme) {
    return {
      title: '',
      contentsId: initialContentsId,
      linkTarget: 'current',
      stday: null,
      fnsday: null,
      useYn: 'y',
    };
  }
  return {
    title: theme.TITLE,
    contentsId: theme.CONTENTSID ?? '',
    linkTarget: theme.LINK_TARGET,
    stday: theme.STDAY,
    fnsday: theme.FNSDAY,
    useYn: theme.USEYN,
  };
}

function isSameValues(a: ThemeFormValues, b: ThemeFormValues): boolean {
  return (
    a.title === b.title &&
    a.contentsId === b.contentsId &&
    a.linkTarget === b.linkTarget &&
    a.stday === b.stday &&
    a.fnsday === b.fnsday &&
    a.useYn === b.useYn
  );
}

export type ThemeFormProps = {
  mode: 'create' | 'edit';
  themeId: string | null;
  langCd: LangCd;
  initialContentsId: string;
  onCreated: (newThemeId: string) => void;
  onDeleted: () => void;
  onCancelCreate: () => void;
  onDirtyChange: (dirty: boolean) => void;
};

/**
 * MAIN-02 테마여행 등록·수정 폼 (기획서 6.2절, main-evt.html MAIN-02)
 */
export function ThemeForm({
  mode,
  themeId,
  langCd,
  initialContentsId,
  onCreated,
  onDeleted,
  onCancelCreate,
  onDirtyChange,
}: ThemeFormProps) {
  const perm = usePerm();
  const canEdit = perm.update;

  const themes = useDb((s) => s.tables.VJ_DGT_THEME_TRAVEL);
  const contents = useDb((s) => s.tables.MOCK_VJ_CONTENTS);
  const codes = useDb((s) => s.tables.NWD_CODE);

  const targetTheme = useMemo(
    () =>
      mode === 'edit' && themeId
        ? themes.find((t) => t.THEMEID === themeId) ?? null
        : null,
    [mode, themeId, themes]
  );

  const effectiveLangCd: LangCd =
    mode === 'edit' && targetTheme ? targetTheme.LANGCD : langCd;

  const langLabel = useMemo(() => {
    const label = codeName({ NWD_CODE: codes }, 'langcd', effectiveLangCd);
    return label || getLangInfo(effectiveLangCd).name;
  }, [codes, effectiveLangCd]);

  const [values, setValues] = useState<ThemeFormValues>(() =>
    buildInitialValues(targetTheme, initialContentsId)
  );
  const [savedSnapshot, setSavedSnapshot] = useState<ThemeFormValues>(() =>
    buildInitialValues(targetTheme, initialContentsId)
  );
  const [errors, setErrors] = useState<ThemeFormErrors>({});
  const [changeContentOpen, setChangeContentOpen] = useState<boolean>(false);
  const saveState = useSaveState();

  const langInputId = useId();
  const titleInputId = useId();
  const contentsIdInputId = useId();
  const targetInputId = useId();
  const stdayInputId = useId();
  const fnsdayInputId = useId();
  const useYnInputId = useId();

  const titleRef = useRef<InputRef>(null);
  const contentsIdWrapRef = useRef<HTMLDivElement>(null);
  const periodWrapRef = useRef<HTMLDivElement>(null);

  const linkedContent = useMemo(
    () =>
      values.contentsId
        ? contents.find((c) => c.CONTENTSID === values.contentsId) ?? null
        : null,
    [contents, values.contentsId]
  );

  const isDirty = canEdit && !isSameValues(values, savedSnapshot);
  useUnsavedGuard(isDirty);

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange(false);
    };
  }, [onDirtyChange]);

  useEffect(() => {
    if (!canEdit && changeContentOpen) {
      setChangeContentOpen(false);
    }
  }, [canEdit, changeContentOpen]);

  const updateField = <K extends keyof ThemeFormValues>(
    field: K,
    nextValue: ThemeFormValues[K]
  ) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    if (field === 'title' || field === 'contentsId') {
      const errorKey: ThemeFormErrorKey = field;
      setErrors((prev) => {
        if (!prev[errorKey]) return prev;
        const next = { ...prev };
        delete next[errorKey];
        return next;
      });
    }
    saveState.reset();
  };

  const updatePeriod = (nextStart: string | null, nextEnd: string | null) => {
    setValues((prev) => ({ ...prev, stday: nextStart, fnsday: nextEnd }));
    setErrors((prev) => {
      if (!prev.period) return prev;
      if (Boolean(nextStart) !== Boolean(nextEnd)) return prev;
      const next = { ...prev };
      delete next.period;
      return next;
    });
    saveState.reset();
  };

  const handleSelectChangedContent = (content: MockVjContent) => {
    updateField('contentsId', content.CONTENTSID);
  };

  const focusFirstError = (nextErrors: ThemeFormErrors, periodReversed: boolean) => {
    if (nextErrors.title) {
      titleRef.current?.focus();
      titleRef.current?.input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (nextErrors.contentsId) {
      contentsIdWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (nextErrors.period || periodReversed) {
      periodWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleSave = () => {
    if (!canEdit) return;

    const nextErrors: ThemeFormErrors = {};
    const trimmedTitle = values.title.trim();

    if (!trimmedTitle) {
      nextErrors.title = requiredMsg('테마 타이틀', 'input');
    } else if (byteLength(values.title) > 200) {
      nextErrors.title = `최대 200 byte(${bytesHint(200)})까지 입력할 수 있습니다.`;
    }

    if (!values.contentsId.trim()) {
      nextErrors.contentsId = requiredMsg('콘텐츠 ID', 'select');
    }

    const periodHalf = Boolean(values.stday) !== Boolean(values.fnsday);
    const periodReversed = isYmdRangeReversed(values.stday, values.fnsday);
    if (periodHalf) {
      nextErrors.period = PERIOD_PAIR_MSG;
    }

    if (Object.keys(nextErrors).length > 0 || periodReversed) {
      setErrors(nextErrors);
      saveState.setInvalid();
      focusFirstError(nextErrors, periodReversed);
      return;
    }

    // F-14·F-16 검사: LANGCD 및 CONTENTSID 존재 확인
    const db = useDb.getState();
    const langExists = db.tables.NWD_CODE.some(
      (c) => c.GROUP_ID === 'langcd' && c.CODE === effectiveLangCd
    );
    const contentExists = db.tables.MOCK_VJ_CONTENTS.some(
      (c) => c.CONTENTSID === values.contentsId
    );
    if (!langExists || !contentExists) {
      getMessageApi().error('연결할 대상을 찾을 수 없습니다.');
      saveState.setInvalid();
      return;
    }

    const nextSavedValues: ThemeFormValues = {
      title: trimmedTitle,
      contentsId: values.contentsId,
      linkTarget: values.linkTarget,
      stday: values.stday,
      fnsday: values.fnsday,
      useYn: values.useYn,
    };

    if (mode === 'create') {
      const newId = db.nextId('THM', 6);
      const maxSort = db.tables.VJ_DGT_THEME_TRAVEL.filter(
        (t) => t.LANGCD === effectiveLangCd
      ).reduce((max, row) => Math.max(max, row.SORT_ORDER), 0);

      db.insert('VJ_DGT_THEME_TRAVEL', {
        THEMEID: newId,
        LANGCD: effectiveLangCd,
        TITLE: trimmedTitle,
        CONTENTSID: values.contentsId,
        STDAY: values.stday,
        FNSDAY: values.fnsday,
        LINK_TARGET: values.linkTarget,
        SORT_ORDER: maxSort + 1,
        USEYN: values.useYn,
      });

      setErrors({});
      setValues(nextSavedValues);
      setSavedSnapshot(nextSavedValues);
      saveState.setSaved();
      onCreated(newId);
    } else if (themeId) {
      db.update('VJ_DGT_THEME_TRAVEL', themeId, {
        TITLE: trimmedTitle,
        CONTENTSID: values.contentsId,
        STDAY: values.stday,
        FNSDAY: values.fnsday,
        LINK_TARGET: values.linkTarget,
        USEYN: values.useYn,
      });

      setErrors({});
      setValues(nextSavedValues);
      setSavedSnapshot(nextSavedValues);
      saveState.setSaved();
    }
  };

  const handleDelete = () => {
    if (!canEdit || mode !== 'edit' || !themeId) return;
    getModalApi().confirm({
      title: null,
      icon: null,
      content: '테마여행을 삭제하면 되돌릴 수 없습니다. 삭제할까요?',
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: () => {
        useDb.getState().hardDelete('VJ_DGT_THEME_TRAVEL', themeId);
        getMessageApi().success('테마여행을 삭제했습니다.');
        onDeleted();
      },
    });
  };

  const handleCancel = async () => {
    if (!canEdit) return;
    if (isDirty) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    if (mode === 'create') {
      onCancelCreate();
    } else {
      setValues(savedSnapshot);
      setErrors({});
      saveState.reset();
    }
  };

  const heading = mode === 'create' ? '테마여행 등록' : '테마여행 수정';

  return (
    <div className="split-detail-form">
      <h3 className="split-detail-title">{heading}</h3>
      <RecordIdRow label="ID" value={mode === 'edit' ? themeId : null} />

      <Form component="div" disabled={!canEdit} className="sys-antd-form">
        <div className="sys-form-table">
          {/* 언어 */}
          <div className="sys-form-row">
            <div className="sys-form-th">
              <label htmlFor={langInputId}>언어</label>
            </div>
            <div className="sys-form-td">
              <Input
                id={langInputId}
                value={langLabel}
                disabled
                className="split-input-sm"
              />
            </div>
          </div>

          {/* 연결 콘텐츠 미리보기 */}
          <div className="sys-form-row">
            <div className="sys-form-th">
              <span>연결 콘텐츠 미리보기</span>
            </div>
            <div className="sys-form-td">
              {linkedContent ? (
                <div className="split-content-preview">
                  <StoredImage
                    src={linkedContent.THUMBNAIL}
                    alt={linkedContent.TITLE_KR}
                    width={112}
                    height={72}
                    className="split-content-thumb"
                  />
                  <div className="split-content-info">
                    <div className="split-content-title">{linkedContent.TITLE_KR}</div>
                    <div className="sys-form-help">{linkedContent.CONTENTS_TYPE}</div>
                  </div>
                </div>
              ) : (
                <div className="split-content-missing">콘텐츠를 찾을 수 없습니다.</div>
              )}
            </div>
          </div>

          {/* 테마 타이틀 */}
          <div className="sys-form-row">
            <div className="sys-form-th is-required">
              <label htmlFor={titleInputId}>테마 타이틀</label>
            </div>
            <div className="sys-form-td">
              <div className="sys-form-field">
                <ByteLimitInput
                  ref={titleRef}
                  id={titleInputId}
                  value={values.title}
                  onChange={(v) => updateField('title', v)}
                  maxBytes={200}
                  status={errors.title ? 'error' : undefined}
                  disabled={!canEdit}
                />
                {errors.title && (
                  <div className="sys-form-error" role="alert">
                    {errors.title}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 콘텐츠 ID */}
          <div className="sys-form-row">
            <div className="sys-form-th is-required">
              <label htmlFor={contentsIdInputId}>콘텐츠 ID</label>
            </div>
            <div className="sys-form-td" ref={contentsIdWrapRef}>
              <div className="sys-form-field">
                <div className="sys-form-inline">
                  <Input
                    id={contentsIdInputId}
                    value={values.contentsId}
                    disabled
                    status={errors.contentsId ? 'error' : undefined}
                    className="mono-text split-input-content-id"
                  />
                  {mode === 'edit' && canEdit && (
                    <Button
                      size="small"
                      disabled={false}
                      onClick={() => setChangeContentOpen(true)}
                    >
                      콘텐츠 변경
                    </Button>
                  )}
                </div>
                {errors.contentsId && (
                  <div className="sys-form-error" role="alert">
                    {errors.contentsId}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 링크 타겟 */}
          <div className="sys-form-row">
            <div className="sys-form-th is-required">
              <label htmlFor={targetInputId}>링크 타겟</label>
            </div>
            <div className="sys-form-td">
              <Radio.Group
                id={targetInputId}
                aria-label="링크 타겟"
                value={values.linkTarget}
                onChange={(e) => updateField('linkTarget', e.target.value as LinkTarget)}
                disabled={!canEdit}
              >
                <Radio value="current">현재 탭</Radio>
                <Radio value="new">새 탭</Radio>
              </Radio.Group>
            </div>
          </div>

          {/* 노출 시작일 / 종료일 */}
          <div className="sys-form-row">
            <div className="sys-form-th">
              <label htmlFor={stdayInputId}>노출 시작일 / 종료일</label>
            </div>
            <div className="sys-form-td" ref={periodWrapRef}>
              <div className="sys-form-field">
                <YmdRangeInput
                  start={values.stday}
                  end={values.fnsday}
                  onChange={updatePeriod}
                  disabled={!canEdit}
                  startLabel="노출 시작일"
                  endLabel="노출 종료일"
                  startId={stdayInputId}
                  endId={fnsdayInputId}
                  error={errors.period}
                />
                <div className="sys-form-help">비우면 상시 노출됩니다.</div>
              </div>
            </div>
          </div>

          {/* 사용여부 */}
          <div className="sys-form-row">
            <div className="sys-form-th is-required">
              <label htmlFor={useYnInputId}>사용여부</label>
            </div>
            <div className="sys-form-td">
              <YnRadio
                id={useYnInputId}
                aria-label="사용여부"
                value={values.useYn}
                onChange={(v) => updateField('useYn', v)}
                disabled={!canEdit}
              />
            </div>
          </div>
        </div>
      </Form>

      {canEdit && (
        <FormFooter
          left={
            mode === 'edit' ? (
              <Button danger onClick={handleDelete}>
                삭제
              </Button>
            ) : null
          }
        >
          <Button onClick={() => void handleCancel()}>취소</Button>
          <SaveButton state={saveState.state} onClick={handleSave} />
        </FormFooter>
      )}

      {mode === 'edit' && canEdit && (
        <ContentSearchModal
          open={changeContentOpen}
          onClose={() => setChangeContentOpen(false)}
          onSelect={handleSelectChangedContent}
        />
      )}
    </div>
  );
}
