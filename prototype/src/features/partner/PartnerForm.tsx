import { Button, Card, Form, Input, InputNumber, Tag, type InputRef } from 'antd';
import type { TextAreaRef } from 'antd/es/input/TextArea';
import type { InputNumberRef } from 'rc-input-number';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePerm } from '../../app/permission';
import {
  confirmUnsaved,
  getMessageApi,
  getModalApi,
  useUnsavedGuard,
} from '../../app/unsaved';
import { ByteLimitInput } from '../../components/ByteLimitInput';
import { ContentSearchModal } from '../../components/ContentSearchModal';
import { FormFooter } from '../../components/FormFooter';
import { ImageUpload } from '../../components/ImageUpload';
import { LangTabs, MockTranslateNotice } from '../../components/LangTabs';
import { PagePanel } from '../../components/PagePanel';
import { SaveButton, useSaveState } from '../../components/SaveButton';
import { StoredImage } from '../../components/StoredImage';
import { WebEditor } from '../../components/WebEditor';
import { YmdRangeInput } from '../../components/YmdRangeInput';
import { YnRadio } from '../../components/YnRadio';
import { useDb } from '../../data/db';
import type { LangCd, MockVjContent, YN } from '../../data/types';
import { fmtNumber } from '../../lib/format';
import { isEditorEmpty } from '../../lib/html';
import { LANGS, type LangInfo } from '../../lib/langs';
import { requiredMsg } from '../../lib/messages';
import { mockTranslate, mockTranslateHtml } from '../../lib/translateMock';
import { QrLinkSection } from './QrLinkSection';
import { SpotCategoryModal } from './SpotCategoryModal';
import {
  buildPartnerInitialValues,
  buildPartnerQrItems,
  coordToRaw,
  countActivePartnerDependencies,
  EXPOSED_LANG_NAME_MSG,
  hasAtMostDecimals,
  hasPendingQrChanges,
  isSamePartnerValues,
  parseStrictCoord,
  parseStrictInt,
  resolveSpotCategories,
  savePartner,
  sortSpotCategoryCodes,
  validatePartnerForm,
  type PartnerFocusTarget,
  type PartnerFormErrors,
  type PartnerFormValues,
  type PartnerLangEntry,
  type PartnerLangFieldErrors,
  type QrLinkItem,
} from './partnerRepo';

type LangTextField = 'partnerName' | 'summary' | 'benefitStep1' | 'benefitStep2';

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

function focusAndScrollInputNumber(ref: InputNumberRef | null): void {
  if (!ref) return;
  ref.focus();
  const el = ref.nativeElement ?? (ref as unknown as HTMLElement);
  el?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
}

/** 0 이상 정수만 입력 허용 (음수·소수·지수 입력 막음, Q-PTN-03) */
function handleNonNegIntKeyDown(e: React.KeyboardEvent<HTMLInputElement>): void {
  if (e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing) return;
  if (e.key.length > 1) return;
  if (!/^[0-9]$/.test(e.key)) {
    e.preventDefault();
  }
}

/** 1 이상 정수만 입력 허용 (0·음수·소수 입력 막음, Q-PTN-03) */
function handlePositiveIntKeyDown(
  e: React.KeyboardEvent<HTMLInputElement>
): void {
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
  if (nextStr.startsWith('0')) {
    e.preventDefault();
  }
}

/** 위도(-90~90)·경도(-180~180), 소수 8자리 이내 입력 제한 (Q-PTN-03) */
function makeCoordKeyDown(min: number, max: number, maxDecimals: number) {
  return (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing) return;
    if (e.key.length > 1) return;
    if (!/^[0-9.-]$/.test(e.key)) {
      e.preventDefault();
      return;
    }
    const input = e.currentTarget;
    const cur = input.value;
    const start = input.selectionStart ?? cur.length;
    const end = input.selectionEnd ?? cur.length;
    const nextStr = cur.slice(0, start) + e.key + cur.slice(end);

    if (!/^-?\d*(\.\d*)?$/.test(nextStr)) {
      e.preventDefault();
      return;
    }

    const dotIdx = nextStr.indexOf('.');
    if (dotIdx !== -1 && nextStr.length - dotIdx - 1 > maxDecimals) {
      e.preventDefault();
      return;
    }

    if (
      nextStr !== '' &&
      nextStr !== '-' &&
      nextStr !== '.' &&
      nextStr !== '-.'
    ) {
      const num = Number(nextStr);
      if (Number.isNaN(num) || num < min || num > max) {
        e.preventDefault();
      }
    }
  };
}

const handleLatKeyDown = makeCoordKeyDown(-90, 90, 8);
const handleLngKeyDown = makeCoordKeyDown(-180, 180, 8);

/** 0 이상 정수 InputNumber 파서 (붙여 넣은 비정상 문자열이 DOM을 덮지 않게 차단, CR-33·D-29①) */
function strictNonNegIntParser(displayValue: string | undefined): number {
  const trimmed = (displayValue ?? '').trim();
  if (trimmed === '') return '' as unknown as number;
  const parsed = parseStrictInt(trimmed);
  return parsed != null && parsed >= 0
    ? (trimmed as unknown as number)
    : Number.NaN;
}

/** 1 이상 정수 InputNumber 파서 (CR-33·D-29①) */
function strictPositiveIntParser(displayValue: string | undefined): number {
  const trimmed = (displayValue ?? '').trim();
  if (trimmed === '') return '' as unknown as number;
  const parsed = parseStrictInt(trimmed);
  return parsed != null && parsed >= 1
    ? (trimmed as unknown as number)
    : Number.NaN;
}

/** 좌표 InputNumber 파서 (범위·소수 8자리 이내만 통과, CR-33·D-29①) */
function makeStrictCoordParser(min: number, max: number) {
  return (displayValue: string | undefined): number => {
    const trimmed = (displayValue ?? '').trim();
    if (trimmed === '') return '' as unknown as number;
    const parsed = parseStrictCoord(trimmed, min, max, 8);
    return parsed != null ? (trimmed as unknown as number) : Number.NaN;
  };
}

const strictLatParser = makeStrictCoordParser(-90, 90);
const strictLngParser = makeStrictCoordParser(-180, 180);

export type PartnerFormProps = {
  mode: 'create' | 'edit';
  partnerId: string | null;
  onBackToList: () => void;
  onCreated: (newPartnerId: string) => void;
};

/**
 * PTN-02 제휴처 등록·수정 (기획서 6.7절, ptn.html PTN-02, T10·T11)
 */
export function PartnerForm({
  mode,
  partnerId,
  onBackToList,
  onCreated,
}: PartnerFormProps) {
  const perm = usePerm();
  const canEdit = perm.update;

  const partners = useDb((s) => s.tables.VJ_DGT_PARTNERS);
  const contents = useDb((s) => s.tables.MOCK_VJ_CONTENTS);
  const codeGroups = useDb((s) => s.tables.NWD_CODE_GROUP);
  const codes = useDb((s) => s.tables.NWD_CODE);

  const targetPartner = useMemo(
    () =>
      mode === 'edit' && partnerId
        ? partners.find((p) => p.PARTNERID === partnerId) ?? null
        : null,
    [mode, partnerId, partners]
  );

  const [initialValues] = useState<PartnerFormValues>(() =>
    buildPartnerInitialValues(targetPartner, { NWD_CODE: codes })
  );
  const [values, setValues] = useState<PartnerFormValues>(initialValues);
  const [savedSnapshot, setSavedSnapshot] =
    useState<PartnerFormValues>(initialValues);
  const [qrItems, setQrItems] = useState<QrLinkItem[]>(() =>
    buildPartnerQrItems(
      useDb.getState().tables,
      mode === 'edit' ? partnerId : null
    )
  );
  const [translatedLangs, setTranslatedLangs] = useState<
    Partial<Record<LangCd, boolean>>
  >({});
  const [activeLang, setActiveLang] = useState<LangCd>('kr');
  const [errors, setErrors] = useState<PartnerFormErrors>({});
  const [contentModalOpen, setContentModalOpen] = useState<boolean>(false);
  const [tagModalOpen, setTagModalOpen] = useState<boolean>(false);
  const [numInputEpoch, setNumInputEpoch] = useState<number>(0);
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

  const idBase = useId();
  const rewardPointInputId = `${idBase}-rewardPoint`;
  const stdayInputId = `${idBase}-stday`;
  const fnsdayInputId = `${idBase}-fnsday`;
  const latInputId = `${idBase}-lat`;
  const lngInputId = `${idBase}-lng`;
  const naverPlaceIdInputId = `${idBase}-naverPlaceId`;
  const useYnInputId = `${idBase}-useYn`;
  const locationAuthYnInputId = `${idBase}-locationAuthYn`;
  const authRadiusInputId = `${idBase}-authRadius`;

  const rewardPointRef = useRef<InputNumberRef>(null);
  const thumbnailWrapRef = useRef<HTMLDivElement>(null);
  const periodWrapRef = useRef<HTMLDivElement>(null);
  const categoriesWrapRef = useRef<HTMLDivElement>(null);
  const latRef = useRef<InputNumberRef>(null);
  const lngRef = useRef<InputNumberRef>(null);
  const naverPlaceIdRef = useRef<InputRef>(null);
  const authRadiusRef = useRef<InputNumberRef>(null);
  const langFieldRefs = useRef<
    Partial<Record<LangCd, Partial<Record<LangTextField, InputRef | TextAreaRef | null>>>>
  >({});

  const pendingFocusRef = useRef<PartnerFocusTarget | null>(null);
  const [focusTick, setFocusTick] = useState(0);

  // 수정 권한이 사라지면 팝업을 닫음
  useEffect(() => {
    if (!canEdit) {
      if (contentModalOpen) setContentModalOpen(false);
      if (tagModalOpen) setTagModalOpen(false);
    }
  }, [canEdit, contentModalOpen, tagModalOpen]);

  // 첫 검증 오류 위치로 스크롤·포커스 (D-15⑥, R-07)
  useEffect(() => {
    const target = pendingFocusRef.current;
    if (!target) return;
    pendingFocusRef.current = null;

    const rafId = window.requestAnimationFrame(() => {
      switch (target.type) {
        case 'rewardPoint':
          focusAndScrollInputNumber(rewardPointRef.current);
          break;
        case 'thumbnail':
          thumbnailWrapRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
          });
          break;
        case 'period':
          periodWrapRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
          });
          break;
        case 'categories':
          categoriesWrapRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
          });
          break;
        case 'latitude':
          focusAndScrollInputNumber(latRef.current);
          break;
        case 'longitude':
          focusAndScrollInputNumber(lngRef.current);
          break;
        case 'naverPlaceId':
          focusAndScrollInput(naverPlaceIdRef.current);
          break;
        case 'authRadius':
          focusAndScrollInputNumber(authRadiusRef.current);
          break;
        case 'langField': {
          const fieldRef = langFieldRefs.current[target.lang]?.[target.field] ?? null;
          focusAndScrollInput(fieldRef);
          break;
        }
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [focusTick]);

  const linkedContent = useMemo(
    () =>
      values.contentsId
        ? contents.find((c) => c.CONTENTSID === values.contentsId) ?? null
        : null,
    [contents, values.contentsId]
  );

  const selectedCategoryItems = useMemo(
    () =>
      resolveSpotCategories(
        { NWD_CODE_GROUP: codeGroups, NWD_CODE: codes },
        values.categories
      ),
    [codeGroups, codes, values.categories]
  );

  const errorLangs = useMemo<LangCd[]>(
    () =>
      LANGS.map((l) => l.code).filter((code) => {
        const e = errors.langs?.[code];
        return Boolean(
          e && (e.partnerName || e.summary || e.benefitStep1 || e.benefitStep2)
        );
      }),
    [errors.langs]
  );

  const isDirty =
    canEdit &&
    (!isSamePartnerValues(values, savedSnapshot) ||
      hasPendingQrChanges(qrItems));
  useUnsavedGuard(isDirty);

  const handleQrItemsChange = (nextItems: QrLinkItem[]) => {
    setQrItems(nextItems);
    saveState.reset();
  };

  const updateField = <K extends Exclude<keyof PartnerFormValues, 'langs'>>(
    field: K,
    nextValue: PartnerFormValues[K]
  ) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    if (
      field === 'rewardPoint' ||
      field === 'thumbnail' ||
      field === 'categories' ||
      field === 'naverPlaceId' ||
      field === 'authRadius'
    ) {
      const errorKey: keyof Pick<
        PartnerFormErrors,
        'rewardPoint' | 'thumbnail' | 'categories' | 'naverPlaceId' | 'authRadius'
      > = field;
      setErrors((prev) => {
        if (!prev[errorKey]) return prev;
        const next = { ...prev };
        delete next[errorKey];
        return next;
      });
    }
    saveState.reset();
  };

  const handleSelectContent = (content: MockVjContent) => {
    setValues((prev) => ({ ...prev, contentsId: content.CONTENTSID }));
    setErrors((prev) => {
      let changed = false;
      const next: PartnerFormErrors = { ...prev };

      if (next.thumbnail) {
        delete next.thumbnail;
        changed = true;
      }

      if (next.langs) {
        const krReqMsg = requiredMsg('제휴처명', 'input');
        const nextLangs = { ...next.langs };
        let langsChanged = false;

        for (const lang of LANGS) {
          const le = nextLangs[lang.code];
          if (!le?.partnerName) continue;
          const shouldClear =
            (lang.code === 'kr' && le.partnerName === krReqMsg) ||
            (lang.code !== 'kr' && le.partnerName === EXPOSED_LANG_NAME_MSG);
          if (shouldClear) {
            const cleaned: PartnerLangFieldErrors = { ...le };
            delete cleaned.partnerName;
            if (Object.keys(cleaned).length === 0) {
              delete nextLangs[lang.code];
            } else {
              nextLangs[lang.code] = cleaned;
            }
            langsChanged = true;
          }
        }

        if (langsChanged) {
          if (Object.keys(nextLangs).length === 0) {
            delete next.langs;
          } else {
            next.langs = nextLangs;
          }
          changed = true;
        }
      }

      return changed ? next : prev;
    });
    saveState.reset();
  };

  const handleUnlinkContent = () => {
    if (!canEdit) return;
    setValues((prev) => ({ ...prev, contentsId: null }));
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

  const handleConfirmCategories = (nextCodes: string[]) => {
    const sorted = sortSpotCategoryCodes({ NWD_CODE: codes }, nextCodes);
    setValues((prev) => ({ ...prev, categories: sorted }));
    if (sorted.length > 0) {
      setErrors((prev) => {
        if (!prev.categories) return prev;
        const next = { ...prev };
        delete next.categories;
        return next;
      });
    }
    saveState.reset();
  };

  const handleRemoveCategory = (codeToRemove: string) => {
    if (!canEdit) return;
    setValues((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c !== codeToRemove),
    }));
    saveState.reset();
  };

  const clearNumberError = (field: 'rewardPoint' | 'authRadius') => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleRewardPointChange = (val: number | null) => {
    if (val !== null && (!Number.isInteger(val) || val < 0)) {
      return;
    }
    setValues((prev) => ({
      ...prev,
      rewardPoint: val,
      rewardPointRaw: val == null ? '' : String(val),
    }));
    clearNumberError('rewardPoint');
    saveState.reset();
  };

  const handleRewardPointInput = (raw: string) => {
    setValues((prev) => ({
      ...prev,
      rewardPointRaw: raw,
    }));
    clearNumberError('rewardPoint');
    saveState.reset();
  };

  const handleRewardPointPressEnter = () => {
    setValues((prev) => ({
      ...prev,
      rewardPointRaw: prev.rewardPoint == null ? '' : String(prev.rewardPoint),
    }));
  };

  const handleAuthRadiusChange = (val: number | null) => {
    if (val !== null && (!Number.isInteger(val) || val < 1)) {
      return;
    }
    setValues((prev) => ({
      ...prev,
      authRadius: val,
      authRadiusRaw: val == null ? '' : String(val),
    }));
    clearNumberError('authRadius');
    saveState.reset();
  };

  const handleAuthRadiusInput = (raw: string) => {
    setValues((prev) => ({
      ...prev,
      authRadiusRaw: raw,
    }));
    clearNumberError('authRadius');
    saveState.reset();
  };

  const handleAuthRadiusPressEnter = () => {
    setValues((prev) => ({
      ...prev,
      authRadiusRaw: prev.authRadius == null ? '' : String(prev.authRadius),
    }));
  };

  const clearCoordErrors = (
    field: 'latitude' | 'longitude',
    pairBalanced: boolean
  ) => {
    setErrors((prevErr) => {
      let changed = false;
      const nextErr = { ...prevErr };
      if (nextErr[field]) {
        delete nextErr[field];
        changed = true;
      }
      if (nextErr.coords && pairBalanced) {
        delete nextErr.coords;
        changed = true;
      }
      return changed ? nextErr : prevErr;
    });
  };

  const handleCoordChange = (
    field: 'latitude' | 'longitude',
    nextVal: number | null
  ) => {
    const min = field === 'latitude' ? -90 : -180;
    const max = field === 'latitude' ? 90 : 180;
    if (
      nextVal !== null &&
      (!Number.isFinite(nextVal) ||
        nextVal < min ||
        nextVal > max ||
        !hasAtMostDecimals(nextVal, 8))
    ) {
      return;
    }

    const rawField = field === 'latitude' ? 'latitudeRaw' : 'longitudeRaw';
    const nextRaw = coordToRaw(nextVal);
    const nextLatHas =
      field === 'latitude'
        ? nextRaw.trim().length > 0
        : values.latitudeRaw.trim().length > 0;
    const nextLngHas =
      field === 'longitude'
        ? nextRaw.trim().length > 0
        : values.longitudeRaw.trim().length > 0;

    setValues((prev) => ({
      ...prev,
      [field]: nextVal,
      [rawField]: nextRaw,
    }));
    clearCoordErrors(field, nextLatHas === nextLngHas);
    saveState.reset();
  };

  const handleCoordInput = (field: 'latitude' | 'longitude', raw: string) => {
    const rawField = field === 'latitude' ? 'latitudeRaw' : 'longitudeRaw';
    const nextLatHas =
      field === 'latitude'
        ? raw.trim().length > 0
        : values.latitudeRaw.trim().length > 0;
    const nextLngHas =
      field === 'longitude'
        ? raw.trim().length > 0
        : values.longitudeRaw.trim().length > 0;

    setValues((prev) => ({
      ...prev,
      [rawField]: raw,
    }));
    clearCoordErrors(field, nextLatHas === nextLngHas);
    saveState.reset();
  };

  const handleCoordPressEnter = (field: 'latitude' | 'longitude') => {
    const rawField = field === 'latitude' ? 'latitudeRaw' : 'longitudeRaw';
    setValues((prev) => ({
      ...prev,
      [rawField]: coordToRaw(prev[field]),
    }));
  };

  const handleLocationAuthYnChange = (nextYn: YN) => {
    // N으로 바꿔도 기존 AUTH_RADIUS 값은 지우지 않는다 (기획서 6.7절, T10)
    // 단, 반경 입력란이 언마운트되었다가 다시 열릴 때 DOM과 어긋나지 않게 미확정 원문만 기존 값에 맞춘다
    setValues((prev) => ({
      ...prev,
      locationAuthYn: nextYn,
      authRadiusRaw:
        nextYn === 'n'
          ? prev.authRadius == null
            ? ''
            : String(prev.authRadius)
          : prev.authRadiusRaw,
    }));
    if (nextYn === 'n') {
      setErrors((prev) => {
        if (!prev.authRadius) return prev;
        const next = { ...prev };
        delete next.authRadius;
        return next;
      });
    }
    saveState.reset();
  };

  const updateLangField = <K extends keyof PartnerLangEntry>(
    langCode: LangCd,
    field: K,
    nextValue: PartnerLangEntry[K]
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
      const nextLangErr: PartnerLangFieldErrors = { ...langErr };

      if (
        field === 'partnerName' ||
        field === 'summary' ||
        field === 'benefitStep1' ||
        field === 'benefitStep2'
      ) {
        const textField: LangTextField = field;
        if (nextLangErr[textField]) {
          delete nextLangErr[textField];
          changed = true;
        }
      }

      if (
        field === 'useYn' &&
        langCode !== 'kr' &&
        nextValue === 'n' &&
        nextLangErr.partnerName === EXPOSED_LANG_NAME_MSG
      ) {
        delete nextLangErr.partnerName;
        changed = true;
      }

      if (!changed) return prev;

      const nextLangs = { ...prev.langs };
      if (Object.keys(nextLangErr).length === 0) {
        delete nextLangs[langCode];
      } else {
        nextLangs[langCode] = nextLangErr;
      }

      const next: PartnerFormErrors = { ...prev };
      if (Object.keys(nextLangs).length === 0) {
        delete next.langs;
      } else {
        next.langs = nextLangs;
      }
      return next;
    });

    if (langCode !== 'kr' && field !== 'useYn') {
      setTranslatedLangs((prev) => {
        if (!prev[langCode]) return prev;
        const next = { ...prev };
        delete next[langCode];
        return next;
      });
    }

    saveState.reset();
  };

  const handleTranslate = async (lang: LangInfo) => {
    if (!canEdit || lang.code === 'kr') return;

    const kr = values.langs.kr;
    const hasKrName = kr.partnerName.trim().length > 0;
    const hasKrSummary = kr.summary.trim().length > 0;
    const hasKrDetail = !isEditorEmpty(kr.detailDescription);
    const hasKrBenefit1 = kr.benefitStep1.trim().length > 0;
    const hasKrBenefit2 = kr.benefitStep2.trim().length > 0;

    if (
      !hasKrName &&
      !hasKrSummary &&
      !hasKrDetail &&
      !hasKrBenefit1 &&
      !hasKrBenefit2
    ) {
      getMessageApi().warning('국문 내용을 먼저 입력하세요.');
      return;
    }

    const target = values.langs[lang.code];
    const hasTargetValue =
      target.partnerName.trim().length > 0 ||
      target.summary.trim().length > 0 ||
      !isEditorEmpty(target.detailDescription) ||
      target.benefitStep1.trim().length > 0 ||
      target.benefitStep2.trim().length > 0;

    if (hasTargetValue) {
      const ok = await confirmDialog('기존 내용을 덮어씁니다. 계속할까요?');
      if (!ok || !isMountedRef.current || !canEditRef.current) return;
    }

    const [tName, tSummary, tDetail, tBenefit1, tBenefit2] = await Promise.all([
      hasKrName ? mockTranslate(kr.partnerName, lang.code) : Promise.resolve(null),
      hasKrSummary ? mockTranslate(kr.summary, lang.code) : Promise.resolve(null),
      hasKrDetail
        ? mockTranslateHtml(kr.detailDescription, lang.code)
        : Promise.resolve(null),
      hasKrBenefit1
        ? mockTranslate(kr.benefitStep1, lang.code)
        : Promise.resolve(null),
      hasKrBenefit2
        ? mockTranslate(kr.benefitStep2, lang.code)
        : Promise.resolve(null),
    ]);

    if (!isMountedRef.current || !canEditRef.current) return;

    setValues((prev) => {
      const prevEntry = prev.langs[lang.code];
      return {
        ...prev,
        langs: {
          ...prev.langs,
          [lang.code]: {
            ...prevEntry,
            partnerName: tName !== null ? tName : prevEntry.partnerName,
            summary: tSummary !== null ? tSummary : prevEntry.summary,
            detailDescription:
              tDetail !== null ? tDetail : prevEntry.detailDescription,
            benefitStep1:
              tBenefit1 !== null ? tBenefit1 : prevEntry.benefitStep1,
            benefitStep2:
              tBenefit2 !== null ? tBenefit2 : prevEntry.benefitStep2,
          },
        },
      };
    });

    setErrors((prev) => {
      const langErr = prev.langs?.[lang.code];
      if (!langErr) return prev;
      const nextLangErr: PartnerLangFieldErrors = { ...langErr };
      let changed = false;

      if (tName !== null && nextLangErr.partnerName) {
        delete nextLangErr.partnerName;
        changed = true;
      }
      if (tSummary !== null && nextLangErr.summary) {
        delete nextLangErr.summary;
        changed = true;
      }
      if (tBenefit1 !== null && nextLangErr.benefitStep1) {
        delete nextLangErr.benefitStep1;
        changed = true;
      }
      if (tBenefit2 !== null && nextLangErr.benefitStep2) {
        delete nextLangErr.benefitStep2;
        changed = true;
      }

      if (!changed) return prev;

      const nextLangs = { ...prev.langs };
      if (Object.keys(nextLangErr).length === 0) {
        delete nextLangs[lang.code];
      } else {
        nextLangs[lang.code] = nextLangErr;
      }

      const next: PartnerFormErrors = { ...prev };
      if (Object.keys(nextLangs).length === 0) {
        delete next.langs;
      } else {
        next.langs = nextLangs;
      }
      return next;
    });

    setTranslatedLangs((prev) => ({ ...prev, [lang.code]: true }));
    saveState.reset();
  };

  const handleSave = async () => {
    if (!canEdit || savingRef.current) return;

    const validation = validatePartnerForm(values);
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

    // [확정 D-14①] 저장된 사용여부가 Y인 제휴처를 N으로 저장할 때 사용 중 쿠폰·배지 경고
    if (mode === 'edit' && partnerId && values.useYn === 'n') {
      const currentTables = useDb.getState().tables;
      const savedRow = currentTables.VJ_DGT_PARTNERS.find(
        (p) => p.PARTNERID === partnerId
      );
      if (savedRow?.USEYN === 'y') {
        const { activeCouponCount, activeBadgeCount } =
          countActivePartnerDependencies(currentTables, partnerId);
        if (activeCouponCount + activeBadgeCount >= 1) {
          savingRef.current = true;
          try {
            const ok = await confirmDialog(
              `이 제휴처를 대상으로 하는 사용 중 쿠폰 ${fmtNumber(activeCouponCount)}건, 배지 ${fmtNumber(activeBadgeCount)}건이 있습니다. 그래도 사용 중지할까요?`
            );
            if (!ok || !isMountedRef.current || !canEditRef.current) return;
          } finally {
            savingRef.current = false;
          }
        }
      }
    }

    const result = savePartner({ mode, partnerId, values, qrItems });
    if (!result.ok) {
      getMessageApi().error(result.message);
      saveState.setInvalid();
      return;
    }

    const needNumSync =
      values.rewardPointRaw !== result.normalizedValues.rewardPointRaw ||
      values.latitudeRaw !== result.normalizedValues.latitudeRaw ||
      values.longitudeRaw !== result.normalizedValues.longitudeRaw ||
      values.authRadiusRaw !== result.normalizedValues.authRadiusRaw;

    setErrors({});
    setValues(result.normalizedValues);
    setSavedSnapshot(result.normalizedValues);
    setQrItems(result.savedQrItems);
    setTranslatedLangs({});
    if (needNumSync) setNumInputEpoch((e) => e + 1);
    saveState.setSaved();

    if (mode === 'create') {
      onCreated(result.partnerId);
    }
  };

  const handleCancel = async () => {
    if (isDirty) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    onBackToList();
  };

  const panelTitle = mode === 'create' ? '제휴처 등록' : '제휴처 수정';

  return (
    <PagePanel title={panelTitle}>
      <Form component="div" disabled={!canEdit} className="sys-antd-form">
        <div className="event-form-sections">
          {/* ① 장소 / 기본 */}
          <Card size="small" title="장소 / 기본" className="event-section-card">
            <div className="sys-form-table">
              {/* 제휴처ID (R-03) */}
              <div className="sys-form-row">
                <div className="sys-form-th">
                  <span>제휴처ID</span>
                </div>
                <div className="sys-form-td">
                  <div className="partner-readonly-id" aria-label="제휴처ID">
                    {mode === 'edit' && partnerId ? (
                      <span className="mono-text">{partnerId}</span>
                    ) : (
                      <span className="record-id-placeholder">
                        저장 시 자동 생성
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* 연결 콘텐츠 */}
              <div className="sys-form-row">
                <div className="sys-form-th">
                  <span>연결 콘텐츠</span>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field">
                    <div className="sys-form-inline">
                      {canEdit && (
                        <Button onClick={() => setContentModalOpen(true)}>
                          장소 검색
                        </Button>
                      )}
                      <span className="sys-form-help">
                        없어도 등록할 수 있습니다. 연결하면 사용자 제휴처 상세에
                        &apos;비짓제주에서 자세히 보기&apos; 링크가 생깁니다.
                      </span>
                    </div>

                    {values.contentsId && (
                      <div className="partner-linked-content">
                        {linkedContent ? (
                          <>
                            <StoredImage
                              src={linkedContent.THUMBNAIL}
                              alt={linkedContent.TITLE_KR}
                              width={112}
                              height={76}
                              className="partner-linked-thumb"
                            />
                            <div className="partner-linked-info">
                              <div className="partner-linked-title">
                                {linkedContent.TITLE_KR}
                              </div>
                              <div className="mono-text partner-linked-id">
                                {linkedContent.CONTENTSID}
                              </div>
                              <div className="sys-form-help">
                                {linkedContent.ADDRESS}
                              </div>
                              {canEdit && (
                                <div className="partner-linked-actions">
                                  <Button
                                    size="small"
                                    onClick={handleUnlinkContent}
                                  >
                                    연결 해제
                                  </Button>
                                </div>
                              )}
                            </div>
                          </>
                        ) : (
                          <div className="partner-linked-info">
                            <div className="mono-text">{values.contentsId}</div>
                            <div className="sys-form-help">
                              콘텐츠를 찾을 수 없습니다.
                            </div>
                            {canEdit && (
                              <div className="partner-linked-actions">
                                <Button
                                  size="small"
                                  onClick={handleUnlinkContent}
                                >
                                  연결 해제
                                </Button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 인증 시 부여 포인트 */}
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <label htmlFor={rewardPointInputId}>
                    인증 시 부여 포인트
                  </label>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field">
                    <div className="sys-form-inline">
                      <InputNumber<number>
                        key={`reward-${numInputEpoch}`}
                        ref={rewardPointRef}
                        id={rewardPointInputId}
                        min={0}
                        step={1}
                        precision={0}
                        changeOnWheel={false}
                        changeOnBlur={false}
                        parser={strictNonNegIntParser}
                        value={values.rewardPoint}
                        status={errors.rewardPoint ? 'error' : undefined}
                        onKeyDown={handleNonNegIntKeyDown}
                        onChange={handleRewardPointChange}
                        onInput={handleRewardPointInput}
                        onPressEnter={handleRewardPointPressEnter}
                        disabled={!canEdit}
                        style={{ width: 140 }}
                      />
                      <span className="partner-unit-text">P</span>
                    </div>
                    {errors.rewardPoint && (
                      <div className="sys-form-error" role="alert">
                        {errors.rewardPoint}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 대표 썸네일 */}
              <div className="sys-form-row">
                <div className="sys-form-th">
                  <span>대표 썸네일</span>
                </div>
                <div className="sys-form-td" ref={thumbnailWrapRef}>
                  <div className="sys-form-field">
                    <ImageUpload
                      value={values.thumbnail}
                      onChange={(v) => updateField('thumbnail', v)}
                      maxSizeMB={5}
                      disabled={!canEdit}
                      status={errors.thumbnail ? 'error' : undefined}
                    />
                    <div className="sys-form-help">
                      연결 콘텐츠가 있어도 썸네일이 먼저 노출됩니다.
                    </div>
                    {errors.thumbnail && (
                      <div className="sys-form-error" role="alert">
                        {errors.thumbnail}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 유효기간 시작 / 종료 */}
              <div className="sys-form-row">
                <div className="sys-form-th">
                  <label htmlFor={stdayInputId}>유효기간 시작 / 종료</label>
                </div>
                <div className="sys-form-td" ref={periodWrapRef}>
                  <div className="sys-form-field">
                    <YmdRangeInput
                      start={values.stday}
                      end={values.fnsday}
                      onChange={updatePeriod}
                      disabled={!canEdit}
                      startLabel="유효기간 시작일"
                      endLabel="유효기간 종료일"
                      startId={stdayInputId}
                      endId={fnsdayInputId}
                      error={errors.period}
                    />
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* ② 스팟 분류 */}
          <Card size="small" title="스팟 분류" className="event-section-card">
            <div className="sys-form-table">
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <span>태그</span>
                </div>
                <div className="sys-form-td" ref={categoriesWrapRef}>
                  <div className="sys-form-field">
                    <div className="partner-tag-row">
                      {selectedCategoryItems.map((item) => (
                        <Tag
                          key={item.code}
                          closable={
                            canEdit
                              ? { 'aria-label': `${item.label} 삭제` }
                              : false
                          }
                          onClose={(e) => {
                            e.preventDefault();
                            handleRemoveCategory(item.code);
                          }}
                          style={{ marginInlineEnd: 0 }}
                          className={
                            item.inactive
                              ? 'partner-category-tag-inactive'
                              : undefined
                          }
                        >
                          {item.label}
                        </Tag>
                      ))}
                      {canEdit && (
                        <Button onClick={() => setTagModalOpen(true)}>
                          태그표
                        </Button>
                      )}
                      <span className="sys-form-help">
                        화면 이름은 &apos;태그&apos;지만 스팟 분류를 고릅니다.
                      </span>
                    </div>
                    {errors.categories && (
                      <div className="sys-form-error" role="alert">
                        {errors.categories}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* ③ 연결된 QR(태그) */}
          <Card
            size="small"
            title="연결된 QR(태그)"
            className="event-section-card"
          >
            <QrLinkSection
              partnerId={mode === 'edit' ? partnerId : null}
              items={qrItems}
              canEdit={canEdit}
              onChange={handleQrItemsChange}
            />
          </Card>

          {/* ④ 위치 정보 */}
          <Card size="small" title="위치 정보" className="event-section-card">
            <div className="sys-form-table">
              {/* 위도 / 경도 */}
              <div className="sys-form-row">
                <div className="sys-form-th">
                  <label htmlFor={latInputId}>위도 / 경도</label>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field">
                    <div className="sys-form-inline">
                      <InputNumber<number>
                        key={`lat-${numInputEpoch}`}
                        ref={latRef}
                        id={latInputId}
                        aria-label="위도"
                        placeholder="위도"
                        min={-90}
                        max={90}
                        controls={false}
                        changeOnWheel={false}
                        changeOnBlur={false}
                        parser={strictLatParser}
                        value={values.latitude}
                        status={
                          errors.latitude ||
                          (errors.coords && values.latitudeRaw.trim() === '')
                            ? 'error'
                            : undefined
                        }
                        onKeyDown={handleLatKeyDown}
                        onChange={(val) => handleCoordChange('latitude', val)}
                        onInput={(raw) => handleCoordInput('latitude', raw)}
                        onPressEnter={() => handleCoordPressEnter('latitude')}
                        disabled={!canEdit}
                        style={{ width: 170 }}
                      />
                      <InputNumber<number>
                        key={`lng-${numInputEpoch}`}
                        ref={lngRef}
                        id={lngInputId}
                        aria-label="경도"
                        placeholder="경도"
                        min={-180}
                        max={180}
                        controls={false}
                        changeOnWheel={false}
                        changeOnBlur={false}
                        parser={strictLngParser}
                        value={values.longitude}
                        status={
                          errors.longitude ||
                          (errors.coords && values.longitudeRaw.trim() === '')
                            ? 'error'
                            : undefined
                        }
                        onKeyDown={handleLngKeyDown}
                        onChange={(val) => handleCoordChange('longitude', val)}
                        onInput={(raw) => handleCoordInput('longitude', raw)}
                        onPressEnter={() => handleCoordPressEnter('longitude')}
                        disabled={!canEdit}
                        style={{ width: 170 }}
                      />
                    </div>
                    {errors.latitude && (
                      <div className="sys-form-error" role="alert">
                        {errors.latitude}
                      </div>
                    )}
                    {errors.longitude && (
                      <div className="sys-form-error" role="alert">
                        {errors.longitude}
                      </div>
                    )}
                    {errors.coords && (
                      <div className="sys-form-error" role="alert">
                        {errors.coords}
                      </div>
                    )}
                    <div className="sys-form-help">
                      입력하면 연결 콘텐츠 좌표보다 우선합니다.
                    </div>
                    {linkedContent && (
                      <div className="sys-form-help">
                        연결 콘텐츠 좌표: {linkedContent.LATITUDE},{' '}
                        {linkedContent.LONGITUDE}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 네이버 플레이스 ID */}
              <div className="sys-form-row">
                <div className="sys-form-th">
                  <label htmlFor={naverPlaceIdInputId}>네이버 플레이스 ID</label>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field">
                    <Input
                      ref={naverPlaceIdRef}
                      id={naverPlaceIdInputId}
                      value={values.naverPlaceId}
                      maxLength={50}
                      inputMode="numeric"
                      status={errors.naverPlaceId ? 'error' : undefined}
                      disabled={!canEdit}
                      onKeyDown={handleNonNegIntKeyDown}
                      onChange={(e) =>
                        updateField(
                          'naverPlaceId',
                          e.target.value.replace(/\D/g, '').slice(0, 50)
                        )
                      }
                      className="partner-input-md"
                    />
                    <div className="sys-form-help">
                      사용자 제휴처 상세의 &apos;네이버지도에서 자세히 보기(길찾기)&apos; 링크에 쓰입니다.
                    </div>
                    <div className="sys-form-help">
                      네이버 지도에서 장소를 열었을 때 주소 끝의 숫자를 넣습니다(예: map.naver.com/p/entry/place/1234567890 → 1234567890).
                    </div>
                    {errors.naverPlaceId && (
                      <div className="sys-form-error" role="alert">
                        {errors.naverPlaceId}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* ⑤ 운영 / 위치 인증 */}
          <Card
            size="small"
            title="운영 / 위치 인증"
            className="event-section-card"
          >
            <div className="sys-form-table">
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

              {/* 위치 인증 적용 여부 */}
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <label htmlFor={locationAuthYnInputId}>
                    위치 인증 적용 여부
                  </label>
                </div>
                <div className="sys-form-td">
                  <YnRadio
                    id={locationAuthYnInputId}
                    aria-label="위치 인증 적용 여부"
                    value={values.locationAuthYn}
                    onChange={handleLocationAuthYnChange}
                    disabled={!canEdit}
                  />
                </div>
              </div>

              {/* 위치 인증 반경(m) — 위치 인증 적용 Y일 때만 노출 */}
              {values.locationAuthYn === 'y' && (
                <div className="sys-form-row">
                  <div className="sys-form-th is-required">
                    <label htmlFor={authRadiusInputId}>
                      위치 인증 반경(m)
                    </label>
                  </div>
                  <div className="sys-form-td">
                    <div className="sys-form-field">
                      <div className="sys-form-inline">
                        <InputNumber<number>
                          key={`radius-${numInputEpoch}`}
                          ref={authRadiusRef}
                          id={authRadiusInputId}
                          min={1}
                          step={1}
                          precision={0}
                          changeOnWheel={false}
                          changeOnBlur={false}
                          parser={strictPositiveIntParser}
                          value={values.authRadius}
                          status={errors.authRadius ? 'error' : undefined}
                          onKeyDown={handlePositiveIntKeyDown}
                          onChange={handleAuthRadiusChange}
                          onInput={handleAuthRadiusInput}
                          onPressEnter={handleAuthRadiusPressEnter}
                          disabled={!canEdit}
                          style={{ width: 140 }}
                        />
                        <span className="partner-unit-text">m</span>
                      </div>
                      {errors.authRadius && (
                        <div className="sys-form-error" role="alert">
                          {errors.authRadius}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </Card>

          {/* ⑥ 다국어 */}
          <Card size="small" title="다국어" className="event-section-card">
            <LangTabs
              mode="translate"
              disabled={!canEdit}
              activeLang={activeLang}
              onActiveLangChange={setActiveLang}
              errorLangs={errorLangs}
              onTranslate={handleTranslate}
              render={(lang) => {
                const entry = values.langs[lang.code];
                const langErr = errors.langs?.[lang.code];
                const langUseYnId = `${idBase}-langUseYn-${lang.code}`;
                const nameInputId = `${idBase}-partnerName-${lang.code}`;
                const summaryInputId = `${idBase}-summary-${lang.code}`;
                const benefit1InputId = `${idBase}-benefit1-${lang.code}`;
                const benefit2InputId = `${idBase}-benefit2-${lang.code}`;

                const setLangFieldRef =
                  (field: LangTextField) =>
                  (el: InputRef | TextAreaRef | null) => {
                    if (!langFieldRefs.current[lang.code]) {
                      langFieldRefs.current[lang.code] = {};
                    }
                    langFieldRefs.current[lang.code]![field] = el;
                  };

                return (
                  <>
                    {lang.code !== 'kr' && translatedLangs[lang.code] && (
                      <MockTranslateNotice />
                    )}
                    <div className="sys-form-table">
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

                    {/* 제휴처명 */}
                    <div className="sys-form-row">
                      <div className="sys-form-th">
                        <label htmlFor={nameInputId}>제휴처명</label>
                      </div>
                      <div className="sys-form-td">
                        <div className="sys-form-field">
                          <ByteLimitInput
                            ref={setLangFieldRef('partnerName')}
                            id={nameInputId}
                            value={entry.partnerName}
                            onChange={(v) =>
                              updateLangField(lang.code, 'partnerName', v)
                            }
                            maxBytes={200}
                            status={langErr?.partnerName ? 'error' : undefined}
                            disabled={!canEdit}
                          />
                          <div className="sys-form-help">
                            비우면 연결 콘텐츠명이 표시됩니다.
                          </div>
                          {langErr?.partnerName && (
                            <div className="sys-form-error" role="alert">
                              {langErr.partnerName}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 간편 설명(목록 노출) */}
                    <div className="sys-form-row">
                      <div className="sys-form-th">
                        <label htmlFor={summaryInputId}>
                          간편 설명(목록 노출)
                        </label>
                      </div>
                      <div className="sys-form-td">
                        <div className="sys-form-field">
                          <ByteLimitInput
                            ref={setLangFieldRef('summary')}
                            id={summaryInputId}
                            value={entry.summary}
                            onChange={(v) =>
                              updateLangField(lang.code, 'summary', v)
                            }
                            maxBytes={300}
                            status={langErr?.summary ? 'error' : undefined}
                            disabled={!canEdit}
                          />
                          <div className="sys-form-help">
                            앱 제휴처 목록 카드의 한 줄 소개
                          </div>
                          {langErr?.summary && (
                            <div className="sys-form-error" role="alert">
                              {langErr.summary}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 장소 상세 설명 */}
                    <div className="sys-form-row">
                      <div className="sys-form-th">
                        <span>장소 상세 설명</span>
                      </div>
                      <div className="sys-form-td">
                        <div className="sys-form-field">
                          <WebEditor
                            value={entry.detailDescription}
                            onChange={(html) =>
                              updateLangField(
                                lang.code,
                                'detailDescription',
                                html
                              )
                            }
                            minHeight={200}
                            disabled={!canEdit}
                          />
                          <div className="sys-form-help">
                            이용 안내·주소·운영시간·유의사항을 자유롭게
                            입력합니다.
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 1단계 혜택 */}
                    <div className="sys-form-row">
                      <div className="sys-form-th">
                        <label htmlFor={benefit1InputId}>1단계 혜택</label>
                      </div>
                      <div className="sys-form-td">
                        <div className="sys-form-field">
                          <ByteLimitInput
                            ref={setLangFieldRef('benefitStep1')}
                            id={benefit1InputId}
                            value={entry.benefitStep1}
                            onChange={(v) =>
                              updateLangField(lang.code, 'benefitStep1', v)
                            }
                            maxBytes={500}
                            status={langErr?.benefitStep1 ? 'error' : undefined}
                            disabled={!canEdit}
                          />
                          <div className="sys-form-help">
                            앱·웹 제휴처 목록 카드에도 한 줄로 보입니다.
                          </div>
                          {langErr?.benefitStep1 && (
                            <div className="sys-form-error" role="alert">
                              {langErr.benefitStep1}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 2단계 혜택 */}
                    <div className="sys-form-row">
                      <div className="sys-form-th">
                        <label htmlFor={benefit2InputId}>2단계 혜택</label>
                      </div>
                      <div className="sys-form-td">
                        <div className="sys-form-field">
                          <ByteLimitInput
                            ref={setLangFieldRef('benefitStep2')}
                            id={benefit2InputId}
                            value={entry.benefitStep2}
                            onChange={(v) =>
                              updateLangField(lang.code, 'benefitStep2', v)
                            }
                            maxBytes={500}
                            status={langErr?.benefitStep2 ? 'error' : undefined}
                            disabled={!canEdit}
                          />
                          {langErr?.benefitStep2 && (
                            <div className="sys-form-error" role="alert">
                              {langErr.benefitStep2}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  </>
                );
              }}
            />
          </Card>

          {/* ⑦ 인증 완료 화면 */}
          <Card
            size="small"
            title="인증 완료 화면"
            className="event-section-card"
          >
            <div className="sys-form-table">
              <div className="sys-form-row">
                <div className="sys-form-th">
                  <span>인증 완료 화면 이미지</span>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field">
                    <ImageUpload
                      value={values.successImage}
                      onChange={(v) => updateField('successImage', v)}
                      maxSizeMB={5}
                      recommend={{ width: 1200, height: 675 }}
                      disabled={!canEdit}
                    />
                    <div className="sys-form-help">
                      없으면 기본 축하 애니메이션이 나옵니다.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </Form>

      <FormFooter>
        <Button onClick={() => void handleCancel()}>취소</Button>
        {canEdit && (
          <SaveButton
            state={saveState.state}
            onClick={() => void handleSave()}
          />
        )}
      </FormFooter>

      {canEdit && (
        <>
          <ContentSearchModal
            open={contentModalOpen}
            onClose={() => setContentModalOpen(false)}
            onSelect={handleSelectContent}
          />
          <SpotCategoryModal
            open={tagModalOpen}
            selectedCodes={values.categories}
            onClose={() => setTagModalOpen(false)}
            onConfirm={handleConfirmCategories}
          />
        </>
      )}
    </PagePanel>
  );
}
