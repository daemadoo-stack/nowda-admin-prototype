import { Button, Card, Form, Input, Radio, type InputRef } from 'antd';
import type { TextAreaRef } from 'antd/es/input/TextArea';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePerm } from '../../app/permission';
import {
  confirmUnsaved,
  getMessageApi,
  getModalApi,
  useUnsavedGuard,
} from '../../app/unsaved';
import { ByteLimitInput } from '../../components/ByteLimitInput';
import { FormFooter } from '../../components/FormFooter';
import { LangTabs } from '../../components/LangTabs';
import { PagePanel } from '../../components/PagePanel';
import { PartnerNameText } from '../../components/PartnerNameText';
import { PartnerSearchModal } from '../../components/PartnerSearchModal';
import { RecordIdRow } from '../../components/RecordIdRow';
import { SaveButton, useSaveState } from '../../components/SaveButton';
import { YmdRangeInput } from '../../components/YmdRangeInput';
import { YnRadio } from '../../components/YnRadio';
import { useDb } from '../../data/db';
import {
  buildContentsMap,
  couponQuantity,
} from '../../data/selectors';
import type { IssueType, LangCd, VjDgtPartner } from '../../data/types';
import { fmtNumber } from '../../lib/format';
import { LANGS } from '../../lib/langs';
import { CouponCodeUpload } from './CouponCodeUpload';
import {
  buildCouponInitialValues,
  countActiveWaitCodes,
  EXPOSED_LANG_COUPON_NAME_MSG,
  existingCouponCodeSet,
  countActiveCodes,
  hasIssuedOrUsedCodes,
  isSameCouponValues,
  ISSUE_LOCKED_MSG,
  saveCoupon,
  validateCouponForm,
  type CouponFocusTarget,
  type CouponFormErrors,
  type CouponFormValues,
  type CouponLangEntry,
  type CouponLangFieldErrors,
  type CouponUploadResult,
} from './couponRepo';

function confirmDialog(content: string): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    getModalApi().confirm({
      title: null,
      icon: null,
      content,
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}

function focusAndScrollInput(ref: InputRef | TextAreaRef | null): void {
  if (!ref) return;
  ref.focus();
  const el =
    'input' in ref && ref.input
      ? ref.input
      : 'resizableTextArea' in ref && ref.resizableTextArea?.textArea
        ? ref.resizableTextArea.textArea
        : null;
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

export type CouponFormProps = {
  mode: 'create' | 'edit';
  couponId: string | null;
  onBackToList: () => void;
  onCreated: (newCouponId: string) => void;
  onOpenLog: (couponId: string) => void;
};

/**
 * PTN-04 제휴처 쿠폰 등록·수정 (기획서 6.8절, ptn.html PTN-04, D-14②⑤⑥·D-15⑤·Q-PTN-08·Q-PTN-09)
 */
export function CouponForm({
  mode,
  couponId,
  onBackToList,
  onCreated,
  onOpenLog,
}: CouponFormProps) {
  const perm = usePerm();
  const canEdit = perm.update;

  const coupons = useDb((s) => s.tables.VJ_DGT_COUPON);
  const couponCodes = useDb((s) => s.tables.VJ_DGT_COUPON_CODE);
  const partners = useDb((s) => s.tables.VJ_DGT_PARTNERS);
  const contents = useDb((s) => s.tables.MOCK_VJ_CONTENTS);

  const targetCoupon = useMemo(
    () =>
      mode === 'edit' && couponId
        ? coupons.find((c) => c.COUPONID === couponId) ?? null
        : null,
    [mode, couponId, coupons]
  );

  const [values, setValues] = useState<CouponFormValues>(() =>
    buildCouponInitialValues(targetCoupon)
  );
  const [savedSnapshot, setSavedSnapshot] = useState<CouponFormValues>(() =>
    buildCouponInitialValues(targetCoupon)
  );
  const [uploadResult, setUploadResult] = useState<CouponUploadResult | null>(
    null
  );
  const [fileError, setFileError] = useState<string | null>(null);
  const [activeLang, setActiveLang] = useState<LangCd>('kr');
  const [errors, setErrors] = useState<CouponFormErrors>({});
  const [partnerModalOpen, setPartnerModalOpen] = useState(false);
  const saveState = useSaveState();

  const isMountedRef = useRef(true);
  const canEditRef = useRef(canEdit);
  canEditRef.current = canEdit;
  const savingRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // 수정 권한이 사라지면 제휴처 검색 팝업을 닫음
  useEffect(() => {
    if (!canEdit && partnerModalOpen) {
      setPartnerModalOpen(false);
    }
  }, [canEdit, partnerModalOpen]);

  const idBase = useId();
  const linkUrlInputId = `${idBase}-linkUrl`;
  const stdayInputId = `${idBase}-stday`;
  const fnsdayInputId = `${idBase}-fnsday`;
  const issueTypeInputId = `${idBase}-issueType`;
  const commonCodeInputId = `${idBase}-commonCode`;
  const useYnInputId = `${idBase}-useYn`;

  const langNameRefs = useRef<
    Partial<Record<LangCd, InputRef | TextAreaRef | null>>
  >({});
  const partnerWrapRef = useRef<HTMLDivElement>(null);
  const linkUrlRef = useRef<InputRef | TextAreaRef>(null);
  const periodWrapRef = useRef<HTMLDivElement>(null);
  const commonCodeRef = useRef<InputRef>(null);
  const couponFileWrapRef = useRef<HTMLDivElement>(null);

  const pendingFocusRef = useRef<CouponFocusTarget | null>(null);
  const [focusTick, setFocusTick] = useState(0);

  // 첫 검증 오류 위치로 스크롤·포커스 (D-15⑥, R-07)
  useEffect(() => {
    const target = pendingFocusRef.current;
    if (!target) return;
    pendingFocusRef.current = null;

    const rafId = window.requestAnimationFrame(() => {
      switch (target.type) {
        case 'langName':
          focusAndScrollInput(langNameRefs.current[target.lang] ?? null);
          break;
        case 'partner':
          partnerWrapRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
          });
          partnerWrapRef.current?.querySelector<HTMLElement>('button')?.focus();
          break;
        case 'linkUrl':
          focusAndScrollInput(linkUrlRef.current);
          break;
        case 'period': {
          periodWrapRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
          });
          const focusEl =
            target.which === 'end'
              ? document.getElementById(fnsdayInputId)
              : document.getElementById(stdayInputId);
          (
            focusEl ??
            periodWrapRef.current?.querySelector<HTMLElement>('input')
          )?.focus();
          break;
        }
        case 'commonCode':
          focusAndScrollInput(commonCodeRef.current);
          break;
        case 'couponFile':
          couponFileWrapRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
          });
          break;
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [focusTick, stdayInputId, fnsdayInputId]);

  const contentsMap = useMemo(() => buildContentsMap(contents), [contents]);

  const selectedPartner = useMemo(
    () =>
      values.partnerId
        ? partners.find((p) => p.PARTNERID === values.partnerId) ?? null
        : null,
    [partners, values.partnerId]
  );

  // [확정 D-14②] 수정 화면에서 issued·used 코드가 1건이라도 있으면 발행방식·공통 코드 잠금
  const issueTypeLocked = useMemo(
    () =>
      mode === 'edit' && couponId
        ? hasIssuedOrUsedCodes({ VJ_DGT_COUPON_CODE: couponCodes }, couponId)
        : false,
    [mode, couponId, couponCodes]
  );

  const existingCodes = useMemo(
    () =>
      existingCouponCodeSet(
        { VJ_DGT_COUPON_CODE: couponCodes },
        mode === 'edit' ? couponId : null
      ),
    [mode, couponId, couponCodes]
  );

  // [확정 D-36] 쿠폰번호 파일 머리칸 *: 등록 화면(create), 또는 수정 화면에서 저장된 사용여부 Y 코드가 0건일 때
  // (이번에 올린 파일 결과(uploadResult)와는 무관 — 저장 검증이 보는 저장소 값 기준)
  const couponFileRequired = useMemo(
    () =>
      mode === 'create' ||
      countActiveCodes({ VJ_DGT_COUPON_CODE: couponCodes }, couponId) === 0,
    [mode, couponId, couponCodes]
  );

  const quantitySummary = useMemo(() => {
    if (mode !== 'edit' || !targetCoupon) return null;
    const q = couponQuantity(
      { VJ_DGT_COUPON_CODE: couponCodes },
      targetCoupon.COUPONID
    );
    if (targetCoupon.ISSUE_TYPE === 'common') {
      return `무제한 · 발급 회원 ${fmtNumber(q.members)}명 · 사용 ${fmtNumber(q.useCount)}회`;
    }
    return `전체 ${fmtNumber(q.total)} · 대기 ${fmtNumber(q.wait)} · 발급 ${fmtNumber(q.issued)} · 사용 ${fmtNumber(q.used)}`;
  }, [mode, targetCoupon, couponCodes]);

  const errorLangs = useMemo<LangCd[]>(
    () =>
      LANGS.map((l) => l.code).filter((code) =>
        Boolean(errors.langs?.[code]?.couponName)
      ),
    [errors.langs]
  );

  const isDirty =
    canEdit && (!isSameCouponValues(values, savedSnapshot) || uploadResult !== null);
  useUnsavedGuard(isDirty);

  const updateLangField = <K extends keyof CouponLangEntry>(
    langCode: LangCd,
    field: K,
    nextValue: CouponLangEntry[K]
  ) => {
    setValues((prev) => ({
      ...prev,
      langs: {
        ...prev.langs,
        [langCode]: {
          ...prev.langs[langCode],
          [field]: nextValue,
        },
      },
    }));

    setErrors((prev) => {
      const langErr = prev.langs?.[langCode];
      if (!langErr) return prev;
      let changed = false;
      const nextLangErr: CouponLangFieldErrors = { ...langErr };

      if (field === 'couponName' && nextLangErr.couponName) {
        delete nextLangErr.couponName;
        changed = true;
      }

      if (
        field === 'useYn' &&
        langCode !== 'kr' &&
        nextValue === 'n' &&
        nextLangErr.couponName === EXPOSED_LANG_COUPON_NAME_MSG
      ) {
        delete nextLangErr.couponName;
        changed = true;
      }

      if (!changed) return prev;

      const nextLangs = { ...prev.langs };
      if (!nextLangErr.couponName) {
        delete nextLangs[langCode];
      } else {
        nextLangs[langCode] = nextLangErr;
      }

      const next: CouponFormErrors = { ...prev };
      if (Object.keys(nextLangs).length === 0) {
        delete next.langs;
      } else {
        next.langs = nextLangs;
      }
      return next;
    });

    saveState.reset();
  };

  const handleSelectPartner = (pickedList: VjDgtPartner[]) => {
    const picked = pickedList[0];
    if (!picked) return;
    setValues((prev) => ({ ...prev, partnerId: picked.PARTNERID }));
    setErrors((prev) => {
      if (!prev.partnerId) return prev;
      const next = { ...prev };
      delete next.partnerId;
      return next;
    });
    saveState.reset();
  };

  const updateLinkUrl = (nextUrl: string) => {
    setValues((prev) => ({ ...prev, linkUrl: nextUrl }));
    setErrors((prev) => {
      if (!prev.linkUrl) return prev;
      const next = { ...prev };
      delete next.linkUrl;
      return next;
    });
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

  const handleIssueTypeChange = (nextType: IssueType) => {
    if (!canEdit || issueTypeLocked) return;
    setValues((prev) => ({ ...prev, issueType: nextType }));
    if (nextType === 'common') {
      setUploadResult(null);
      setFileError(null);
      setErrors((prev) => {
        if (!prev.couponFile) return prev;
        const next = { ...prev };
        delete next.couponFile;
        return next;
      });
    } else {
      setErrors((prev) => {
        if (!prev.commonCode) return prev;
        const next = { ...prev };
        delete next.commonCode;
        return next;
      });
    }
    saveState.reset();
  };

  const updateCommonCode = (nextCode: string) => {
    setValues((prev) => ({ ...prev, commonCode: nextCode }));
    setErrors((prev) => {
      if (!prev.commonCode) return prev;
      const next = { ...prev };
      delete next.commonCode;
      return next;
    });
    saveState.reset();
  };

  const handleUploadChange = (next: CouponUploadResult | null) => {
    setUploadResult(next);
    if (next && next.remainingCodes.length > 0) {
      setErrors((prev) => {
        if (!prev.couponFile) return prev;
        const nextErr = { ...prev };
        delete nextErr.couponFile;
        return nextErr;
      });
    }
    saveState.reset();
  };

  const handleSave = async () => {
    if (!canEdit || savingRef.current) return;

    const existingActiveCodeCount =
      mode === 'edit'
        ? countActiveCodes(useDb.getState().tables, couponId)
        : 0;
    const validation = validateCouponForm(
      values,
      uploadResult,
      existingActiveCodeCount
    );
    if (!validation.valid) {
      setErrors(validation.errors);
      saveState.setInvalid();
      if (validation.firstErrorLang) {
        setActiveLang(validation.firstErrorLang);
      }
      pendingFocusRef.current = validation.firstFocus;
      setFocusTick((t) => t + 1);
      return;
    }

    // [확정 D-18 Q-PTN-08] 발행 대기 코드만 있는 개별 쿠폰을 공통으로 바꿔 저장 시 확인 창
    if (
      mode === 'edit' &&
      targetCoupon &&
      targetCoupon.ISSUE_TYPE === 'individual' &&
      values.issueType === 'common'
    ) {
      const waitCount = countActiveWaitCodes(
        useDb.getState().tables,
        targetCoupon.COUPONID
      );
      if (waitCount > 0) {
        savingRef.current = true;
        try {
          const ok = await confirmDialog(
            `발행 대기 코드 ${fmtNumber(waitCount)}건은 사용하지 않게 됩니다.`
          );
          if (!ok || !isMountedRef.current || !canEditRef.current) return;
        } finally {
          savingRef.current = false;
        }
      }
    }

    const result = saveCoupon({
      mode,
      couponId,
      values,
      uploadCodes:
        values.issueType === 'individual'
          ? (uploadResult?.remainingCodes ?? [])
          : [],
    });

    if (!result.ok) {
      getMessageApi().error(result.message);
      saveState.setInvalid();
      return;
    }

    setErrors({});
    setValues(result.normalizedValues);
    setSavedSnapshot(result.normalizedValues);
    setUploadResult(null);
    setFileError(null);
    saveState.setSaved();

    if (mode === 'create') {
      onCreated(result.couponId);
    }
  };

  const handleCancel = async () => {
    if (isDirty) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    onBackToList();
  };

  const handleOpenLog = async () => {
    if (!targetCoupon) return;
    if (isDirty) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    onOpenLog(targetCoupon.COUPONID);
  };

  const panelTitle =
    mode === 'create' ? '제휴처 쿠폰 등록' : '제휴처 쿠폰 수정';

  const partnerLocationText = useMemo(() => {
    if (!selectedPartner) return null;
    if (selectedPartner.LOCATION_AUTHYN === 'y') {
      if (selectedPartner.AUTH_RADIUS != null) {
        return `현재 대상 제휴처: 위치 인증 Y · 반경 ${fmtNumber(selectedPartner.AUTH_RADIUS)}m`;
      }
      return '현재 대상 제휴처: 위치 인증 Y';
    }
    return '현재 대상 제휴처: 위치 인증 N';
  }, [selectedPartner]);

  return (
    <PagePanel title={panelTitle} privacy>
      {/* 수정 화면 위쪽 수량 요약 + [로그] (조회 권한만 있어도 [로그] 동작하도록 Form 바깥에 배치) */}
      {mode === 'edit' && targetCoupon && quantitySummary && (
        <div className="coupon-summary-bar">
          <span className="coupon-summary-text">{quantitySummary}</span>
          <Button onClick={() => void handleOpenLog()}>로그</Button>
        </div>
      )}

      {/* 폼 맨 위 ID 행 (R-03) */}
      <RecordIdRow label="ID" value={mode === 'edit' ? couponId : null} />

      <Form component="div" disabled={!canEdit} className="sys-antd-form">
        <div className="event-form-sections">
          {/* 1. 다국어 */}
          <Card size="small" title="다국어" className="event-section-card">
            <LangTabs
              mode="plain"
              disabled={!canEdit}
              activeLang={activeLang}
              onActiveLangChange={setActiveLang}
              errorLangs={errorLangs}
              render={(lang) => {
                const entry = values.langs[lang.code];
                const langErr = errors.langs?.[lang.code];
                const nameInputId = `${idBase}-name-${lang.code}`;
                const descInputId = `${idBase}-desc-${lang.code}`;
                const langUseYnId = `${idBase}-useYn-${lang.code}`;

                return (
                  <div className="sys-form-table">
                    {/* 쿠폰명 */}
                    <div className="sys-form-row">
                      <div
                        className={`sys-form-th${lang.code === 'kr' ? ' is-required' : ''}`}
                      >
                        <label htmlFor={nameInputId}>쿠폰명</label>
                      </div>
                      <div className="sys-form-td">
                        <div className="sys-form-field">
                          <ByteLimitInput
                            ref={(el) => {
                              langNameRefs.current[lang.code] = el;
                            }}
                            id={nameInputId}
                            value={entry.couponName}
                            onChange={(v) =>
                              updateLangField(lang.code, 'couponName', v)
                            }
                            maxBytes={200}
                            status={langErr?.couponName ? 'error' : undefined}
                            disabled={!canEdit}
                          />
                          {langErr?.couponName && (
                            <div className="sys-form-error" role="alert">
                              {langErr.couponName}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 쿠폰 설명 */}
                    <div className="sys-form-row">
                      <div className="sys-form-th">
                        <label htmlFor={descInputId}>쿠폰 설명</label>
                      </div>
                      <div className="sys-form-td">
                        <div className="sys-form-field">
                          <Input.TextArea
                            id={descInputId}
                            rows={3}
                            value={entry.detailDescription}
                            onChange={(e) =>
                              updateLangField(
                                lang.code,
                                'detailDescription',
                                e.target.value
                              )
                            }
                            disabled={!canEdit}
                          />
                        </div>
                      </div>
                    </div>

                    {/* 해당 언어 앱 노출 */}
                    <div className="sys-form-row">
                      <div className="sys-form-th is-required">
                        <label htmlFor={langUseYnId}>해당 언어 앱 노출</label>
                      </div>
                      <div className="sys-form-td">
                        <YnRadio
                          id={langUseYnId}
                          aria-label={`${lang.tab} 해당 언어 앱 노출`}
                          value={entry.useYn}
                          onChange={(v) =>
                            updateLangField(lang.code, 'useYn', v)
                          }
                          disabled={!canEdit}
                        />
                      </div>
                    </div>
                  </div>
                );
              }}
            />
          </Card>

          {/* 2. 기본 정보 */}
          <Card size="small" title="기본 정보" className="event-section-card">
            <div className="sys-form-table">
              {/* 대상 제휴처 */}
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <span>대상 제휴처</span>
                </div>
                <div className="sys-form-td" ref={partnerWrapRef}>
                  <div className="sys-form-field">
                    <div className="sys-form-inline">
                      {selectedPartner ? (
                        <div className="coupon-selected-partner">
                          <span className="coupon-selected-partner-name">
                            <PartnerNameText
                              partner={selectedPartner}
                              contentsMap={contentsMap}
                              inactive={selectedPartner.USEYN === 'n'}
                            />
                          </span>
                          <span className="mono-text coupon-selected-partner-id">
                            {selectedPartner.PARTNERID}
                          </span>
                        </div>
                      ) : values.partnerId ? (
                        <span className="mono-text">{values.partnerId}</span>
                      ) : null}

                      {canEdit && (
                        <Button onClick={() => setPartnerModalOpen(true)}>
                          제휴처 검색
                        </Button>
                      )}
                    </div>
                    {errors.partnerId && (
                      <div className="sys-form-error" role="alert">
                        {errors.partnerId}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 혜택 상세 연결 URL */}
              <div className="sys-form-row">
                <div className="sys-form-th">
                  <label htmlFor={linkUrlInputId}>혜택 상세 연결 URL</label>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field">
                    <ByteLimitInput
                      ref={linkUrlRef}
                      id={linkUrlInputId}
                      value={values.linkUrl}
                      onChange={updateLinkUrl}
                      maxBytes={500}
                      placeholder="https://example.com/..."
                      status={errors.linkUrl ? 'error' : undefined}
                      disabled={!canEdit}
                    />
                    {errors.linkUrl && (
                      <div className="sys-form-error" role="alert">
                        {errors.linkUrl}
                      </div>
                    )}
                    <div className="sys-form-help">
                      앱에서 새 창으로 열립니다.
                    </div>
                  </div>
                </div>
              </div>

              {/* 운영 유효기간 시작 / 종료 */}
              <div className="sys-form-row">
                <div className="sys-form-th is-required coupon-period-th">
                  <label htmlFor={stdayInputId}>운영 유효기간 시작 / 종료</label>
                </div>
                <div className="sys-form-td" ref={periodWrapRef}>
                  <div className="sys-form-field">
                    <YmdRangeInput
                      start={values.stday}
                      end={values.fnsday}
                      onChange={updatePeriod}
                      disabled={!canEdit}
                      startLabel="운영 유효기간 시작일"
                      endLabel="운영 유효기간 종료일"
                      startId={stdayInputId}
                      endId={fnsdayInputId}
                      startError={errors.stday}
                      endError={errors.fnsday}
                    />
                  </div>
                </div>
              </div>

              {/* 발행방식 */}
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <label htmlFor={issueTypeInputId}>발행방식</label>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field">
                    <div className="sys-form-inline">
                      <Radio.Group
                        id={issueTypeInputId}
                        aria-label="발행방식"
                        value={values.issueType}
                        onChange={(e) =>
                          handleIssueTypeChange(e.target.value as IssueType)
                        }
                        disabled={!canEdit || issueTypeLocked}
                      >
                        <Radio value="common">공통</Radio>
                        <Radio value="individual">개별</Radio>
                      </Radio.Group>
                      {issueTypeLocked && (
                        <span className="sys-form-help">{ISSUE_LOCKED_MSG}</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* 공통 발행 쿠폰 코드 (발행방식 공통일 때만) */}
              {values.issueType === 'common' && (
                <div className="sys-form-row">
                  <div className="sys-form-th is-required">
                    <label htmlFor={commonCodeInputId}>
                      공통 발행 쿠폰 코드
                    </label>
                  </div>
                  <div className="sys-form-td">
                    <div className="sys-form-field">
                      <div className="sys-form-inline">
                        <Input
                          ref={commonCodeRef}
                          id={commonCodeInputId}
                          className="sys-input-md mono-text"
                          value={values.commonCode}
                          onChange={(e) => updateCommonCode(e.target.value)}
                          placeholder="예: ABC2026"
                          status={errors.commonCode ? 'error' : undefined}
                          disabled={!canEdit || issueTypeLocked}
                        />
                        {issueTypeLocked && (
                          <span className="sys-form-help">
                            {ISSUE_LOCKED_MSG}
                          </span>
                        )}
                      </div>
                      {errors.commonCode && (
                        <div className="sys-form-error" role="alert">
                          {errors.commonCode}
                        </div>
                      )}
                      <div className="sys-form-help">
                        회원이 받을 때 이 값 뒤에 중복 방지 해시가 붙습니다(예:
                        ABC2026-1A2B3C4D5E).
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 쿠폰번호 파일 (발행방식 개별일 때만) */}
              {values.issueType === 'individual' && (
                <div className="sys-form-row">
                  <div
                    className={
                      couponFileRequired
                        ? 'sys-form-th is-required'
                        : 'sys-form-th'
                    }
                  >
                    <span>쿠폰번호 파일</span>
                  </div>
                  <div className="sys-form-td" ref={couponFileWrapRef}>
                    <div className="sys-form-field">
                      <CouponCodeUpload
                        result={uploadResult}
                        onChange={handleUploadChange}
                        existingCodes={existingCodes}
                        canEdit={canEdit}
                        validationError={errors.couponFile}
                        fileError={fileError}
                        onFileErrorChange={setFileError}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* 전체 사용여부 */}
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <label htmlFor={useYnInputId}>전체 사용여부</label>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-inline">
                    <YnRadio
                      id={useYnInputId}
                      aria-label="전체 사용여부"
                      value={values.useYn}
                      onChange={(v) => {
                        setValues((prev) => ({ ...prev, useYn: v }));
                        saveState.reset();
                      }}
                      disabled={!canEdit}
                    />
                    <span className="sys-form-help">쿠폰 전체 운영 상태</span>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* 3. 위치 정보 체크 (안내만, 입력 없음 — 7.1절·D-15⑤) */}
          <Card
            size="small"
            title="위치 정보 체크"
            className="event-section-card"
          >
            <div className="coupon-location-guide">
              <p className="coupon-location-main">
                위치 인증은 대상 제휴처의 위치 인증 설정을 따릅니다.
              </p>
              {partnerLocationText && (
                <p className="coupon-location-current">{partnerLocationText}</p>
              )}
            </div>
          </Card>
        </div>
      </Form>

      {/* 폼 아래 오른쪽 [취소] [저장] (삭제 없음, R-04) */}
      <FormFooter>
        <Button onClick={() => void handleCancel()}>취소</Button>
        {canEdit && (
          <SaveButton state={saveState.state} onClick={() => void handleSave()} />
        )}
      </FormFooter>

      <PartnerSearchModal
        open={partnerModalOpen}
        onClose={() => setPartnerModalOpen(false)}
        multiple={false}
        onSelect={handleSelectPartner}
      />
    </PagePanel>
  );
}
