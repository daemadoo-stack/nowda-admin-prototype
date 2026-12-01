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
import { FormFooter } from '../../components/FormFooter';
import { ImageUpload } from '../../components/ImageUpload';
import { RecordIdRow } from '../../components/RecordIdRow';
import { SaveButton, useSaveState } from '../../components/SaveButton';
import { YmdRangeInput, isYmdRangeReversed } from '../../components/YmdRangeInput';
import { YnRadio } from '../../components/YnRadio';
import { useDb } from '../../data/db';
import { codeName } from '../../data/selectors';
import type { LangCd, LinkTarget, VjDgtBanner, YN } from '../../data/types';
import { getLangInfo } from '../../lib/langs';
import { isHttpUrl, LINK_FORMAT_MSG, requiredMsg } from '../../lib/messages';

type BannerFormValues = {
  bannerName: string;
  bannerSubtitle: string;
  bannerImage: string | null;
  stday: string | null;
  fnsday: string | null;
  linkValue: string;
  linkTarget: LinkTarget;
  useYn: YN;
};

type BannerFormErrorKey =
  | 'bannerName'
  | 'bannerSubtitle'
  | 'bannerImage'
  | 'stday'
  | 'fnsday'
  | 'linkValue';

type BannerFormErrors = Partial<Record<BannerFormErrorKey, string>>;

function buildInitialValues(banner: VjDgtBanner | null): BannerFormValues {
  if (!banner) {
    return {
      bannerName: '',
      bannerSubtitle: '',
      bannerImage: null,
      stday: null,
      fnsday: null,
      linkValue: '',
      linkTarget: 'current',
      useYn: 'y',
    };
  }
  return {
    bannerName: banner.BANNER_NAME,
    bannerSubtitle: banner.BANNER_SUBTITLE ?? '',
    bannerImage: banner.BANNER_IMAGE,
    stday: banner.STDAY,
    fnsday: banner.FNSDAY,
    linkValue: banner.LINK_VALUE ?? '',
    linkTarget: banner.LINK_TARGET,
    useYn: banner.USEYN,
  };
}

function isSameValues(a: BannerFormValues, b: BannerFormValues): boolean {
  return (
    a.bannerName === b.bannerName &&
    a.bannerSubtitle === b.bannerSubtitle &&
    a.bannerImage === b.bannerImage &&
    a.stday === b.stday &&
    a.fnsday === b.fnsday &&
    a.linkValue === b.linkValue &&
    a.linkTarget === b.linkTarget &&
    a.useYn === b.useYn
  );
}

export type BannerFormProps = {
  mode: 'create' | 'edit';
  bannerId: string | null;
  langCd: LangCd;
  onCreated: (newBannerId: string) => void;
  onDeleted: () => void;
  onCancelCreate: () => void;
  onDirtyChange: (dirty: boolean) => void;
};

/**
 * MAIN-01 메인 배너 등록·수정 폼 (기획서 6.1절, main-evt.html MAIN-01)
 */
export function BannerForm({
  mode,
  bannerId,
  langCd,
  onCreated,
  onDeleted,
  onCancelCreate,
  onDirtyChange,
}: BannerFormProps) {
  const perm = usePerm();
  const canEdit = perm.update;

  const banners = useDb((s) => s.tables.VJ_DGT_BANNER);
  const codes = useDb((s) => s.tables.NWD_CODE);

  const targetBanner = useMemo(
    () =>
      mode === 'edit' && bannerId
        ? banners.find((b) => b.BANNERID === bannerId) ?? null
        : null,
    [mode, bannerId, banners]
  );

  const effectiveLangCd: LangCd =
    mode === 'edit' && targetBanner ? targetBanner.LANGCD : langCd;

  const langLabel = useMemo(() => {
    const label = codeName({ NWD_CODE: codes }, 'langcd', effectiveLangCd);
    return label || getLangInfo(effectiveLangCd).name;
  }, [codes, effectiveLangCd]);

  const [values, setValues] = useState<BannerFormValues>(() =>
    buildInitialValues(targetBanner)
  );
  const [savedSnapshot, setSavedSnapshot] = useState<BannerFormValues>(() =>
    buildInitialValues(targetBanner)
  );
  const [errors, setErrors] = useState<BannerFormErrors>({});
  const saveState = useSaveState();

  const langInputId = useId();
  const nameInputId = useId();
  const subtitleInputId = useId();
  const stdayInputId = useId();
  const fnsdayInputId = useId();
  const linkInputId = useId();
  const targetInputId = useId();
  const useYnInputId = useId();

  const bannerNameRef = useRef<InputRef>(null);
  const bannerSubtitleRef = useRef<InputRef>(null);
  const bannerImageWrapRef = useRef<HTMLDivElement>(null);
  const periodWrapRef = useRef<HTMLDivElement>(null);
  const linkValueRef = useRef<InputRef>(null);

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

  const updateField = <K extends keyof BannerFormValues>(
    field: K,
    nextValue: BannerFormValues[K]
  ) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    if (
      field === 'bannerName' ||
      field === 'bannerSubtitle' ||
      field === 'bannerImage' ||
      field === 'linkValue'
    ) {
      const errorKey: BannerFormErrorKey = field;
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
      if (!prev.stday && !prev.fnsday) return prev;
      const next = { ...prev };
      if (nextStart) delete next.stday;
      if (nextEnd) delete next.fnsday;
      return next;
    });
    saveState.reset();
  };

  const focusFirstError = (nextErrors: BannerFormErrors, periodReversed: boolean) => {
    if (nextErrors.bannerName) {
      bannerNameRef.current?.focus();
      bannerNameRef.current?.input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (nextErrors.bannerSubtitle) {
      bannerSubtitleRef.current?.focus();
      bannerSubtitleRef.current?.input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (nextErrors.bannerImage) {
      bannerImageWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (nextErrors.stday || nextErrors.fnsday || periodReversed) {
      periodWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (nextErrors.linkValue) {
      linkValueRef.current?.focus();
      linkValueRef.current?.input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleSave = () => {
    if (!canEdit) return;

    const nextErrors: BannerFormErrors = {};
    const trimmedName = values.bannerName.trim();
    const trimmedSubtitle = values.bannerSubtitle.trim();
    const trimmedLink = values.linkValue.trim();

    if (!trimmedName) {
      nextErrors.bannerName = requiredMsg('배너명', 'input');
    } else if (byteLength(values.bannerName) > 200) {
      nextErrors.bannerName = `최대 200 byte(${bytesHint(200)})까지 입력할 수 있습니다.`;
    }

    if (byteLength(values.bannerSubtitle) > 200) {
      nextErrors.bannerSubtitle = `최대 200 byte(${bytesHint(200)})까지 입력할 수 있습니다.`;
    }

    if (!values.bannerImage) {
      nextErrors.bannerImage = requiredMsg('배너 이미지', 'file');
    }

    if (!values.stday) {
      nextErrors.stday = requiredMsg('노출 시작일', 'input');
    }
    if (!values.fnsday) {
      nextErrors.fnsday = requiredMsg('노출 종료일', 'input');
    }
    const periodReversed = isYmdRangeReversed(values.stday, values.fnsday);

    if (trimmedLink && !isHttpUrl(trimmedLink)) {
      nextErrors.linkValue = LINK_FORMAT_MSG;
    } else if (byteLength(values.linkValue) > 500) {
      nextErrors.linkValue = `최대 500 byte(${bytesHint(500)})까지 입력할 수 있습니다.`;
    }

    if (Object.keys(nextErrors).length > 0 || periodReversed) {
      setErrors(nextErrors);
      saveState.setInvalid();
      focusFirstError(nextErrors, periodReversed);
      return;
    }

    // F-14 검사: LANGCD가 공통코드 langcd에 존재하는지 확인
    const db = useDb.getState();
    const langExists = db.tables.NWD_CODE.some(
      (c) => c.GROUP_ID === 'langcd' && c.CODE === effectiveLangCd
    );
    if (!langExists) {
      getMessageApi().error('연결할 대상을 찾을 수 없습니다.');
      saveState.setInvalid();
      return;
    }

    const nextSavedValues: BannerFormValues = {
      bannerName: trimmedName,
      bannerSubtitle: trimmedSubtitle,
      bannerImage: values.bannerImage,
      stday: values.stday,
      fnsday: values.fnsday,
      linkValue: trimmedLink,
      linkTarget: values.linkTarget,
      useYn: values.useYn,
    };

    if (mode === 'create') {
      const newId = db.nextId('BNR', 6);
      const maxSort = db.tables.VJ_DGT_BANNER.filter(
        (b) => b.LANGCD === effectiveLangCd
      ).reduce((max, row) => Math.max(max, row.SORT_ORDER), 0);

      db.insert('VJ_DGT_BANNER', {
        BANNERID: newId,
        LANGCD: effectiveLangCd,
        BANNER_NAME: trimmedName,
        BANNER_SUBTITLE: trimmedSubtitle || null,
        BANNER_IMAGE: values.bannerImage,
        STDAY: values.stday,
        FNSDAY: values.fnsday,
        LINK_VALUE: trimmedLink || null,
        LINK_TARGET: values.linkTarget,
        SORT_ORDER: maxSort + 1,
        USEYN: values.useYn,
      });

      setErrors({});
      setValues(nextSavedValues);
      setSavedSnapshot(nextSavedValues);
      saveState.setSaved();
      onCreated(newId);
    } else if (bannerId) {
      db.update('VJ_DGT_BANNER', bannerId, {
        BANNER_NAME: trimmedName,
        BANNER_SUBTITLE: trimmedSubtitle || null,
        BANNER_IMAGE: values.bannerImage,
        STDAY: values.stday,
        FNSDAY: values.fnsday,
        LINK_VALUE: trimmedLink || null,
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
    if (!canEdit || mode !== 'edit' || !bannerId) return;
    getModalApi().confirm({
      title: null,
      icon: null,
      content: '배너를 삭제하면 되돌릴 수 없습니다. 삭제할까요?',
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: () => {
        useDb.getState().hardDelete('VJ_DGT_BANNER', bannerId);
        getMessageApi().success('배너를 삭제했습니다.');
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

  const heading = mode === 'create' ? '배너 등록' : '배너 수정';

  return (
    <div className="split-detail-form">
      <h3 className="split-detail-title">{heading}</h3>
      <RecordIdRow label="ID" value={mode === 'edit' ? bannerId : null} />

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

          {/* 배너명 */}
          <div className="sys-form-row">
            <div className="sys-form-th is-required">
              <label htmlFor={nameInputId}>배너명</label>
            </div>
            <div className="sys-form-td">
              <div className="sys-form-field">
                <ByteLimitInput
                  ref={bannerNameRef}
                  id={nameInputId}
                  value={values.bannerName}
                  onChange={(v) => updateField('bannerName', v)}
                  maxBytes={200}
                  status={errors.bannerName ? 'error' : undefined}
                  disabled={!canEdit}
                />
                {errors.bannerName && (
                  <div className="sys-form-error" role="alert">
                    {errors.bannerName}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 배너 서브타이틀 */}
          <div className="sys-form-row">
            <div className="sys-form-th">
              <label htmlFor={subtitleInputId}>배너 서브타이틀</label>
            </div>
            <div className="sys-form-td">
              <div className="sys-form-field">
                <ByteLimitInput
                  ref={bannerSubtitleRef}
                  id={subtitleInputId}
                  value={values.bannerSubtitle}
                  onChange={(v) => updateField('bannerSubtitle', v)}
                  maxBytes={200}
                  status={errors.bannerSubtitle ? 'error' : undefined}
                  disabled={!canEdit}
                />
                {errors.bannerSubtitle && (
                  <div className="sys-form-error" role="alert">
                    {errors.bannerSubtitle}
                  </div>
                )}
                <div className="sys-form-help">메인 배너 제목 아래 한 줄로 노출</div>
              </div>
            </div>
          </div>

          {/* 배너 이미지 */}
          <div className="sys-form-row">
            <div className="sys-form-th is-required">
              <span>배너 이미지</span>
            </div>
            <div className="sys-form-td" ref={bannerImageWrapRef}>
              <div className="sys-form-field">
                <ImageUpload
                  value={values.bannerImage}
                  onChange={(v) => updateField('bannerImage', v)}
                  accept={['jpg', 'png', 'webp']}
                  maxSizeMB={5}
                  recommend={{ width: 1920, height: 758 }}
                  disabled={!canEdit}
                  status={errors.bannerImage ? 'error' : undefined}
                />
                {errors.bannerImage && (
                  <div className="sys-form-error" role="alert">
                    {errors.bannerImage}
                  </div>
                )}
                <div className="sys-form-help">
                  모바일은 가운데 기준 375×294 비율로 잘립니다.
                </div>
              </div>
            </div>
          </div>

          {/* 노출 시작일 / 종료일 */}
          <div className="sys-form-row">
            <div className="sys-form-th is-required">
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
                  startError={errors.stday}
                  endError={errors.fnsday}
                />
                <div className="sys-form-help">기간이 지나면 메인에 노출되지 않습니다.</div>
              </div>
            </div>
          </div>

          {/* 링크 값 */}
          <div className="sys-form-row">
            <div className="sys-form-th">
              <label htmlFor={linkInputId}>링크 값</label>
            </div>
            <div className="sys-form-td">
              <div className="sys-form-field">
                <ByteLimitInput
                  ref={linkValueRef}
                  id={linkInputId}
                  value={values.linkValue}
                  onChange={(v) => updateField('linkValue', v)}
                  maxBytes={500}
                  placeholder="https://"
                  status={errors.linkValue ? 'error' : undefined}
                  disabled={!canEdit}
                />
                {errors.linkValue && (
                  <div className="sys-form-error" role="alert">
                    {errors.linkValue}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 열기 방식 */}
          <div className="sys-form-row">
            <div className="sys-form-th is-required">
              <label htmlFor={targetInputId}>열기 방식</label>
            </div>
            <div className="sys-form-td">
              <Radio.Group
                id={targetInputId}
                aria-label="열기 방식"
                value={values.linkTarget}
                onChange={(e) => updateField('linkTarget', e.target.value as LinkTarget)}
                disabled={!canEdit}
              >
                <Radio value="current">현재 탭</Radio>
                <Radio value="new">새 탭</Radio>
              </Radio.Group>
            </div>
          </div>

          {/* 사용여부 */}
          <div className="sys-form-row">
            <div className="sys-form-th is-required">
              <label htmlFor={useYnInputId}>사용여부</label>
            </div>
            <div className="sys-form-td">
              <div className="sys-form-field">
                <div className="sys-form-inline">
                  <YnRadio
                    id={useYnInputId}
                    aria-label="사용여부"
                    value={values.useYn}
                    onChange={(v) => updateField('useYn', v)}
                    disabled={!canEdit}
                  />
                  <span className="sys-form-help">N이면 메인에 노출되지 않습니다.</span>
                </div>
              </div>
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
    </div>
  );
}
