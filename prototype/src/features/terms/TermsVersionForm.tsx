import { Button, Card, DatePicker, type InputRef } from 'antd';
import type { TextAreaRef } from 'antd/es/input/TextArea';
import dayjs, { type Dayjs } from 'dayjs';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useAuthStore } from '../../app/authStore';
import { usePerm } from '../../app/permission';
import {
  confirmUnsaved,
  getMessageApi,
  getModalApi,
  useUnsavedGuard,
} from '../../app/unsaved';
import {
  ByteLimitInput,
  byteLength,
  bytesHint,
} from '../../components/ByteLimitInput';
import { FormFooter } from '../../components/FormFooter';
import { LangTabs, MockTranslateNotice } from '../../components/LangTabs';
import { PagePanel } from '../../components/PagePanel';
import { RecordIdRow } from '../../components/RecordIdRow';
import { SaveButton, useSaveState } from '../../components/SaveButton';
import { WebEditor } from '../../components/WebEditor';
import { useDb } from '../../data/db';
import {
  adminById,
  isTermsTypeActive,
  latestTermsVersion,
  pendingTermsVersion,
  prevTermsVersion,
  termsEndDay,
  termsStatus,
  todayYmd,
} from '../../data/selectors';
import type { LangCd, NwdTermsVersion, TermsStatus } from '../../data/types';
import { fmtDateTime, nowStr, ymdToDate } from '../../lib/format';
import { isEditorEmpty } from '../../lib/html';
import { LANGS, type LangInfo } from '../../lib/langs';
import { formatMsg, requiredMsg } from '../../lib/messages';
import { mockTranslate, mockTranslateHtml } from '../../lib/translateMock';
import { TermsCompareModal, type TermsCompareRight } from './TermsCompareModal';
import { TermsStatusTag } from './TermsTypeTable';

export type TermsVersionFormProps = {
  mode: 'create' | 'detail';
  termsType: string;
  tmvid: string | null;
  onBackToList: () => void;
  onCreated: (newTmvid: string) => void;
  onSwitchToCreate: (termsType: string) => void;
  onStatusRefresh: () => void;
};

type LangEntry = {
  title: string;
  content: string;
};

type TermsFormValues = {
  effectDay: string; // 'YYYYMMDD' or ''
  changeSummary: string;
  langs: Record<LangCd, LangEntry>;
};

type LangFieldErrors = {
  title?: string;
  content?: string;
};

type TermsFormErrors = {
  effectDay?: string;
  changeSummary?: string;
  langs?: Partial<Record<LangCd, LangFieldErrors>>;
};

type FocusTarget =
  | { kind: 'effectDay' }
  | { kind: 'changeSummary' }
  | { kind: 'title'; lang: LangCd }
  | { kind: 'content'; lang: LangCd };

const EMPTY_LANG_NOTE = '비워 두면 이 언어 앱에는 국문 약관이 보입니다.';

function parseYmd(val: string | null | undefined): Dayjs | null {
  if (!val) return null;
  const cleaned = val.replace(/\D/g, '');
  if (cleaned.length !== 8) return null;
  const d = dayjs(cleaned, 'YYYYMMDD', true);
  return d.isValid() ? d : null;
}

function makeEmptyLangs(): Record<LangCd, LangEntry> {
  return {
    kr: { title: '', content: '' },
    en: { title: '', content: '' },
    jp: { title: '', content: '' },
    cn: { title: '', content: '' },
    zh: { title: '', content: '' },
  };
}

function buildLangsFromVersion(v: NwdTermsVersion | null): Record<LangCd, LangEntry> {
  if (!v) return makeEmptyLangs();
  return {
    kr: { title: v.TITLE_KR ?? '', content: v.CONTENT_KR ?? '' },
    en: { title: v.TITLE_EN ?? '', content: v.CONTENT_EN ?? '' },
    jp: { title: v.TITLE_JP ?? '', content: v.CONTENT_JP ?? '' },
    cn: { title: v.TITLE_CN ?? '', content: v.CONTENT_CN ?? '' },
    zh: { title: v.TITLE_ZH ?? '', content: v.CONTENT_ZH ?? '' },
  };
}

function buildValuesFromVersion(v: NwdTermsVersion): TermsFormValues {
  return {
    effectDay: v.EFFECT_DAY,
    changeSummary: v.CHANGE_SUMMARY ?? '',
    langs: buildLangsFromVersion(v),
  };
}

function buildInitialCreateValues(base: NwdTermsVersion | null): TermsFormValues {
  return {
    effectDay: '',
    changeSummary: '',
    langs: buildLangsFromVersion(base),
  };
}

function normalizeHtmlForCompare(html: string): string {
  return isEditorEmpty(html) ? '' : html;
}

function isSameFormValues(a: TermsFormValues, b: TermsFormValues): boolean {
  if (a.effectDay !== b.effectDay) return false;
  if (a.changeSummary !== b.changeSummary) return false;
  for (const lang of LANGS) {
    const la = a.langs[lang.code];
    const lb = b.langs[lang.code];
    if (la.title !== lb.title) return false;
    if (normalizeHtmlForCompare(la.content) !== normalizeHtmlForCompare(lb.content)) {
      return false;
    }
  }
  return true;
}

function buildDraftForCompare(values: TermsFormValues): Partial<NwdTermsVersion> {
  return {
    EFFECT_DAY: values.effectDay,
    TITLE_KR: values.langs.kr.title,
    TITLE_EN: values.langs.en.title || null,
    TITLE_JP: values.langs.jp.title || null,
    TITLE_CN: values.langs.cn.title || null,
    TITLE_ZH: values.langs.zh.title || null,
    CONTENT_KR: isEditorEmpty(values.langs.kr.content) ? null : values.langs.kr.content,
    CONTENT_EN: isEditorEmpty(values.langs.en.content) ? null : values.langs.en.content,
    CONTENT_JP: isEditorEmpty(values.langs.jp.content) ? null : values.langs.jp.content,
    CONTENT_CN: isEditorEmpty(values.langs.cn.content) ? null : values.langs.cn.content,
    CONTENT_ZH: isEditorEmpty(values.langs.zh.content) ? null : values.langs.zh.content,
  };
}

function toPersistedFields(values: TermsFormValues) {
  const normOptText = (s: string) => {
    const trimmed = s.trim();
    return trimmed.length > 0 ? trimmed : null;
  };
  const normOptHtml = (h: string) => (isEditorEmpty(h) ? null : h);

  return {
    EFFECT_DAY: values.effectDay,
    CHANGE_SUMMARY: normOptText(values.changeSummary),
    TITLE_KR: values.langs.kr.title.trim(),
    TITLE_EN: normOptText(values.langs.en.title),
    TITLE_JP: normOptText(values.langs.jp.title),
    TITLE_CN: normOptText(values.langs.cn.title),
    TITLE_ZH: normOptText(values.langs.zh.title),
    CONTENT_KR: values.langs.kr.content,
    CONTENT_EN: normOptHtml(values.langs.en.content),
    CONTENT_JP: normOptHtml(values.langs.jp.content),
    CONTENT_CN: normOptHtml(values.langs.cn.content),
    CONTENT_ZH: normOptHtml(values.langs.zh.content),
  };
}

function normalizeValuesAfterSave(values: TermsFormValues): TermsFormValues {
  const persisted = toPersistedFields(values);
  return {
    effectDay: persisted.EFFECT_DAY,
    changeSummary: persisted.CHANGE_SUMMARY ?? '',
    langs: {
      kr: { title: persisted.TITLE_KR, content: persisted.CONTENT_KR ?? '' },
      en: { title: persisted.TITLE_EN ?? '', content: persisted.CONTENT_EN ?? '' },
      jp: { title: persisted.TITLE_JP ?? '', content: persisted.CONTENT_JP ?? '' },
      cn: { title: persisted.TITLE_CN ?? '', content: persisted.CONTENT_CN ?? '' },
      zh: { title: persisted.TITLE_ZH ?? '', content: persisted.CONTENT_ZH ?? '' },
    },
  };
}

function confirmDialog(content: React.ReactNode): Promise<boolean> {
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

function validateTermsForm(
  values: TermsFormValues,
  options: {
    checkConfirmRules: boolean;
    sameType: readonly NwdTermsVersion[];
    currentTmvid: string | null;
    today: string;
  }
): {
  valid: boolean;
  errors: TermsFormErrors;
  firstFocus: FocusTarget | null;
  firstErrorLang: LangCd | null;
} {
  const errors: TermsFormErrors = {};
  const langErrors: Partial<Record<LangCd, LangFieldErrors>> = {};
  let firstFocus: FocusTarget | null = null;
  let firstErrorLang: LangCd | null = null;

  const setFirstFocus = (target: FocusTarget) => {
    if (!firstFocus) firstFocus = target;
  };
  const markLangError = (lang: LangCd, field: 'title' | 'content', msg: string) => {
    langErrors[lang] = { ...langErrors[lang], [field]: msg };
    if (!firstErrorLang) firstErrorLang = lang;
    setFirstFocus({ kind: field, lang });
  };

  // 1. 시행일 (필수 + 확정/시행 예정일 때 규칙 A·B)
  if (!values.effectDay) {
    errors.effectDay = requiredMsg('시행일', 'input');
    setFirstFocus({ kind: 'effectDay' });
  } else if (options.checkConfirmRules) {
    if (values.effectDay < options.today) {
      errors.effectDay = formatMsg('시행일', '오늘 이후 날짜');
      setFirstFocus({ kind: 'effectDay' });
    } else {
      let maxConfirmed: NwdTermsVersion | null = null;
      for (const item of options.sameType) {
        if (item.USEYN !== 'y' || item.CONFIRMYN !== 'y') continue;
        if (options.currentTmvid && item.TMVID === options.currentTmvid) continue;
        if (
          !maxConfirmed ||
          item.EFFECT_DAY > maxConfirmed.EFFECT_DAY ||
          (item.EFFECT_DAY === maxConfirmed.EFFECT_DAY &&
            item.VERSION_NO > maxConfirmed.VERSION_NO)
        ) {
          maxConfirmed = item;
        }
      }
      if (maxConfirmed && values.effectDay <= maxConfirmed.EFFECT_DAY) {
        errors.effectDay = `시행일은 이전 버전 v${maxConfirmed.VERSION_NO}의 시행일(${ymdToDate(maxConfirmed.EFFECT_DAY)})보다 뒤여야 합니다.`;
        setFirstFocus({ kind: 'effectDay' });
      }
    }
  }

  // 2. 개정 요약 (선택, 최대 500바이트)
  if (byteLength(values.changeSummary) > 500) {
    errors.changeSummary = `최대 500 byte(${bytesHint(500)})까지 입력할 수 있습니다.`;
    setFirstFocus({ kind: 'changeSummary' });
  }

  // 3. 다국어 (LANGS 순 — R-07: 오류 있는 첫 탭으로 전환)
  for (const lang of LANGS) {
    const entry = values.langs[lang.code];
    if (lang.code === 'kr') {
      if (!entry.title.trim()) {
        markLangError('kr', 'title', requiredMsg('약관 제목', 'input'));
      } else if (byteLength(entry.title) > 200) {
        markLangError(
          'kr',
          'title',
          `최대 200 byte(${bytesHint(200)})까지 입력할 수 있습니다.`
        );
      }

      if (isEditorEmpty(entry.content)) {
        markLangError('kr', 'content', requiredMsg('약관 본문', 'input'));
      }
    } else if (byteLength(entry.title) > 200) {
      markLangError(
        lang.code,
        'title',
        `최대 200 byte(${bytesHint(200)})까지 입력할 수 있습니다.`
      );
    }
  }

  if (Object.keys(langErrors).length > 0) {
    errors.langs = langErrors;
  }

  const valid =
    !errors.effectDay && !errors.changeSummary && !errors.langs;

  return { valid, errors, firstFocus, firstErrorLang };
}

/**
 * TRM-02 약관 버전 등록·수정·보기 (기획서 6.17절, trm.html TRM-02)
 */
export function TermsVersionForm({
  mode,
  termsType,
  tmvid,
  onBackToList,
  onCreated,
  onSwitchToCreate,
  onStatusRefresh,
}: TermsVersionFormProps) {
  const perm = usePerm();
  const idBase = useId();
  const saveState = useSaveState();

  const tables = useDb((s) => s.tables);
  const termsVersions = tables.NWD_TERMS_VERSION;

  const isCreate = mode === 'create';

  const currentVersion = useMemo(
    () =>
      !isCreate && tmvid
        ? termsVersions.find((v) => v.TMVID === tmvid) ?? null
        : null,
    [isCreate, tmvid, termsVersions]
  );

  const effectiveTermsType = currentVersion ? currentVersion.TERMS_TYPE : termsType;

  const sameType = useMemo(
    () => termsVersions.filter((v) => v.TERMS_TYPE === effectiveTermsType),
    [termsVersions, effectiveTermsType]
  );

  const [todayTick, setTodayTick] = useState(0);
  const today = useMemo(() => {
    void todayTick;
    return todayYmd();
  }, [todayTick]);

  const displayStatus: TermsStatus = useMemo(() => {
    if (isCreate) return 'draft';
    if (!currentVersion) return 'draft';
    return termsStatus(currentVersion, sameType, today);
  }, [isCreate, currentVersion, sameType, today]);

  const endDay = useMemo(() => {
    if (isCreate || !currentVersion) return null;
    return termsEndDay(currentVersion, sameType, today);
  }, [isCreate, currentVersion, sameType, today]);

  const canEdit = useMemo(() => {
    if (!perm.update) return false;
    if (isCreate) return true;
    return displayStatus === 'draft' || displayStatus === 'scheduled';
  }, [perm.update, isCreate, displayStatus]);

  const readOnly = !canEdit;

  const uiMode: 'create' | 'edit' | 'view' = isCreate
    ? 'create'
    : canEdit
      ? 'edit'
      : 'view';

  const computeInitialValues = useCallback((): TermsFormValues => {
    const allRows = useDb.getState().tables.NWD_TERMS_VERSION;
    if (mode === 'detail' && tmvid) {
      const found = allRows.find((v) => v.TMVID === tmvid);
      if (found) return buildValuesFromVersion(found);
    }
    const list = allRows.filter((v) => v.TERMS_TYPE === termsType);
    const latest = latestTermsVersion(list);
    return buildInitialCreateValues(latest);
  }, [mode, tmvid, termsType]);

  const [values, setValues] = useState<TermsFormValues>(computeInitialValues);
  const [savedSnapshot, setSavedSnapshot] = useState<TermsFormValues>(computeInitialValues);
  const [errors, setErrors] = useState<TermsFormErrors>({});
  const [activeLang, setActiveLang] = useState<LangCd>('kr');
  const [translatedLangs, setTranslatedLangs] = useState<Partial<Record<LangCd, boolean>>>(
    {}
  );
  const [editorResetKey, setEditorResetKey] = useState(0);
  const [compareState, setCompareState] = useState<{
    open: boolean;
    leftId: string | null;
    right: TermsCompareRight | null;
  }>({ open: false, leftId: null, right: null });

  const loadKey = isCreate ? `create:${termsType}` : `detail:${tmvid ?? ''}`;
  const lastLoadedKeyRef = useRef<string>(loadKey);
  const justCreatedIdRef = useRef<string | null>(null);
  const busyRef = useRef<boolean>(false);
  const isMountedRef = useRef<boolean>(true);
  const canEditRef = useRef<boolean>(canEdit);
  canEditRef.current = canEdit;

  // 오류 시 첫 오류 항목 스크롤·포커스용 ref
  const effectDayRowRef = useRef<HTMLDivElement | null>(null);
  const summaryRowRef = useRef<HTMLDivElement | null>(null);
  const summaryInputRef = useRef<InputRef | TextAreaRef | null>(null);
  const titleRowRefs = useRef<Partial<Record<LangCd, HTMLDivElement | null>>>({});
  const titleInputRefs = useRef<Partial<Record<LangCd, InputRef | TextAreaRef | null>>>({});
  const contentRowRefs = useRef<Partial<Record<LangCd, HTMLDivElement | null>>>({});
  const pendingFocusRef = useRef<FocusTarget | null>(null);
  const [focusTick, setFocusTick] = useState(0);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // 모드 또는 대상 버전이 바뀔 때 폼 초기화 (신규 저장 직후 edit 전환은 saveState 유지)
  useEffect(() => {
    if (lastLoadedKeyRef.current === loadKey) return;
    lastLoadedKeyRef.current = loadKey;

    if (!isCreate && tmvid && justCreatedIdRef.current === tmvid) {
      justCreatedIdRef.current = null;
      return;
    }
    justCreatedIdRef.current = null;

    const fresh = computeInitialValues();
    setValues(fresh);
    setSavedSnapshot(fresh);
    setErrors({});
    setActiveLang('kr');
    setTranslatedLangs({});
    setEditorResetKey((k) => k + 1);
    saveState.reset();
  }, [loadKey, isCreate, tmvid, computeInitialValues, saveState]);

  // 오류 발생 후 스크롤·초점 이동 (D-15⑥, R-07)
  useEffect(() => {
    const target = pendingFocusRef.current;
    if (!target) return;
    pendingFocusRef.current = null;

    const rafId = window.requestAnimationFrame(() => {
      if (target.kind === 'effectDay') {
        effectDayRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const input = effectDayRowRef.current?.querySelector('input');
        input?.focus();
      } else if (target.kind === 'changeSummary') {
        summaryRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        summaryInputRef.current?.focus();
      } else if (target.kind === 'title') {
        titleRowRefs.current[target.lang]?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
        titleInputRefs.current[target.lang]?.focus();
      } else if (target.kind === 'content') {
        contentRowRefs.current[target.lang]?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [focusTick]);

  const isDirty = useMemo(
    () => !readOnly && !isSameFormValues(values, savedSnapshot),
    [readOnly, values, savedSnapshot]
  );

  useUnsavedGuard(isDirty);

  // 약관 종류 코드명 및 사용 가능 여부
  const termsTypeName = useMemo(() => {
    const code = tables.NWD_CODE.find(
      (c) => c.GROUP_ID === 'termsType' && c.CODE === effectiveTermsType
    );
    return code ? code.CODE_NAME : effectiveTermsType;
  }, [tables.NWD_CODE, effectiveTermsType]);

  const typeActive = useMemo(
    () => isTermsTypeActive(tables, effectiveTermsType),
    [tables, effectiveTermsType]
  );

  // 버전 번호 표시 (등록 모드: 같은 종류 최대 번호(삭제 포함) + 1)
  const nextVersionNo = useMemo(() => {
    let maxNo = 0;
    for (const item of sameType) {
      if (item.VERSION_NO > maxNo) maxNo = item.VERSION_NO;
    }
    return maxNo + 1;
  }, [sameType]);

  // 복사한 버전 표시
  const baseVersion = useMemo(() => {
    if (isCreate) {
      return latestTermsVersion(sameType);
    }
    if (!currentVersion?.BASE_TMVID) return null;
    return sameType.find((v) => v.TMVID === currentVersion.BASE_TMVID) ?? null;
  }, [isCreate, currentVersion, sameType]);

  // [이전 버전과 비교] 대상
  const prevVersion = useMemo(
    () => prevTermsVersion(sameType, isCreate ? null : currentVersion?.VERSION_NO ?? null),
    [sameType, isCreate, currentVersion]
  );

  // 시행 중 보기에서 [새 버전 만들기] 비활성 사유 (TRM-01과 같은 규칙)
  const pendingVersion = useMemo(
    () => pendingTermsVersion(sameType, today),
    [sameType, today]
  );

  const createDisabledReason = useMemo<string | null>(() => {
    if (!typeActive) return '사용하지 않는 약관 종류입니다.';
    if (pendingVersion) {
      return `작성 중이거나 시행 예정인 버전(v${pendingVersion.VERSION_NO})이 있습니다. 그 버전을 고치세요.`;
    }
    return null;
  }, [typeActive, pendingVersion]);

  // 확정 정보 표시
  const confirmedInfoText = useMemo(() => {
    if (!currentVersion || currentVersion.CONFIRMYN !== 'y') return null;
    const at = fmtDateTime(currentVersion.CONFIRMED_AT);
    const byId = currentVersion.CONFIRMED_BY;
    if (!byId) return at;
    const admin = adminById(tables, byId);
    const byDisplay = admin ? `${admin.ADMIN_NAME}(${admin.ADMIN_ID})` : byId;
    return `${at} · ${byDisplay}`;
  }, [currentVersion, tables]);

  // 상태 줄 문구 (기획서 6.17절·trm.html #2·#18·#19·#20 글자 그대로)
  const statusBannerText = useMemo(() => {
    switch (displayStatus) {
      case 'draft':
        return '작성 중인 버전입니다. [시행 확정]을 눌러야 시행일에 시행됩니다.';
      case 'scheduled':
        return `${ymdToDate(currentVersion?.EFFECT_DAY)}에 자동으로 시행됩니다. 그 전까지 고치거나 삭제할 수 있습니다.`;
      case 'active':
        return '시행 중인 버전입니다. 고칠 수 없습니다. 바꾸려면 [새 버전 만들기]로 새 버전을 만드세요.';
      case 'ended':
        return `종료된 버전입니다(${ymdToDate(currentVersion?.EFFECT_DAY)} ~ ${endDay ? ymdToDate(endDay) : '-'}). 고칠 수 없습니다.`;
      case 'deleted':
        return '삭제된 버전입니다.';
    }
  }, [displayStatus, currentVersion, endDay]);

  const errorLangs = useMemo<LangCd[]>(() => {
    if (!errors.langs) return [];
    return LANGS.map((l) => l.code).filter((code) => Boolean(errors.langs?.[code]));
  }, [errors.langs]);

  // 저장·확정·확정 취소·삭제 직전 상태 재확인 (열어 둔 사이 날짜가 바뀌어 시행됨 방지)
  const ensureStillEditable = (): {
    ok: boolean;
    freshSameType: NwdTermsVersion[];
    freshVersion: NwdTermsVersion | null;
    freshToday: string;
  } => {
    const freshToday = todayYmd();
    const freshTables = useDb.getState().tables;
    const freshSameType = freshTables.NWD_TERMS_VERSION.filter(
      (v) => v.TERMS_TYPE === effectiveTermsType
    );

    if (isCreate) {
      if (!isTermsTypeActive(freshTables, effectiveTermsType)) {
        getMessageApi().warning('사용하지 않는 약관 종류입니다.');
        return { ok: false, freshSameType, freshVersion: null, freshToday };
      }
      const existingPending = pendingTermsVersion(freshSameType, freshToday);
      if (existingPending) {
        getMessageApi().warning(
          `작성 중이거나 시행 예정인 버전(v${existingPending.VERSION_NO})이 있습니다. 그 버전을 고치세요.`
        );
        return { ok: false, freshSameType, freshVersion: null, freshToday };
      }
      return { ok: true, freshSameType, freshVersion: null, freshToday };
    }

    const freshVersion = tmvid
      ? freshSameType.find((v) => v.TMVID === tmvid) ?? null
      : null;

    if (!freshVersion) {
      onBackToList();
      return { ok: false, freshSameType, freshVersion: null, freshToday };
    }

    const freshStatus = termsStatus(freshVersion, freshSameType, freshToday);
    if (freshStatus === 'active' || freshStatus === 'ended') {
      getMessageApi().warning('이미 시행된 버전이라 고칠 수 없습니다.');
      const reverted = buildValuesFromVersion(freshVersion);
      setValues(reverted);
      setSavedSnapshot(reverted);
      setErrors({});
      setTranslatedLangs({});
      saveState.reset();
      setTodayTick((t) => t + 1);
      onStatusRefresh();
      return { ok: false, freshSameType, freshVersion, freshToday };
    }

    if (freshStatus === 'deleted') {
      getMessageApi().warning('삭제된 버전입니다.');
      const reverted = buildValuesFromVersion(freshVersion);
      setValues(reverted);
      setSavedSnapshot(reverted);
      setErrors({});
      setTranslatedLangs({});
      saveState.reset();
      setTodayTick((t) => t + 1);
      onStatusRefresh();
      return { ok: false, freshSameType, freshVersion, freshToday };
    }

    return { ok: true, freshSameType, freshVersion, freshToday };
  };

  // 입력 핸들러
  const handleEffectDayChange = (nextDate: Dayjs | null) => {
    const ymd = nextDate ? nextDate.format('YYYYMMDD') : '';
    setValues((prev) => ({ ...prev, effectDay: ymd }));
    setErrors((prev) => {
      if (!prev.effectDay) return prev;
      const next = { ...prev };
      delete next.effectDay;
      return next;
    });
    saveState.reset();
  };

  const handleSummaryChange = (nextText: string) => {
    setValues((prev) => ({ ...prev, changeSummary: nextText }));
    setErrors((prev) => {
      if (!prev.changeSummary) return prev;
      const next = { ...prev };
      delete next.changeSummary;
      return next;
    });
    saveState.reset();
  };

  const handleLangFieldChange = (
    langCode: LangCd,
    field: 'title' | 'content',
    nextValue: string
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
      if (!langErr || !langErr[field]) return prev;
      const nextLangErr: LangFieldErrors = { ...langErr };
      delete nextLangErr[field];
      const nextLangs = { ...prev.langs };
      if (Object.keys(nextLangErr).length === 0) {
        delete nextLangs[langCode];
      } else {
        nextLangs[langCode] = nextLangErr;
      }
      const next: TermsFormErrors = { ...prev };
      if (Object.keys(nextLangs).length === 0) {
        delete next.langs;
      } else {
        next.langs = nextLangs;
      }
      return next;
    });

    if (langCode !== 'kr') {
      setTranslatedLangs((prev) => {
        if (!prev[langCode]) return prev;
        const next = { ...prev };
        delete next[langCode];
        return next;
      });
    }

    saveState.reset();
  };

  // [국문에서 자동 번역] (4.7절·T11과 동일 규칙)
  const handleTranslate = async (lang: LangInfo) => {
    if (readOnly || lang.code === 'kr') return;

    const kr = values.langs.kr;
    const hasKrTitle = kr.title.trim().length > 0;
    const hasKrContent = !isEditorEmpty(kr.content);

    if (!hasKrTitle && !hasKrContent) {
      getMessageApi().warning('국문 내용을 먼저 입력하세요.');
      return;
    }

    const target = values.langs[lang.code];
    const hasTargetValue =
      target.title.trim().length > 0 || !isEditorEmpty(target.content);

    if (hasTargetValue) {
      const ok = await confirmDialog('기존 내용을 덮어씁니다. 계속할까요?');
      if (!ok || !isMountedRef.current || !canEditRef.current) return;
    }

    const [tTitle, tContent] = await Promise.all([
      hasKrTitle ? mockTranslate(kr.title, lang.code) : Promise.resolve(null),
      hasKrContent ? mockTranslateHtml(kr.content, lang.code) : Promise.resolve(null),
    ]);

    if (!isMountedRef.current || !canEditRef.current) return;

    setValues((prev) => {
      const prevEntry = prev.langs[lang.code];
      return {
        ...prev,
        langs: {
          ...prev.langs,
          [lang.code]: {
            title: tTitle !== null ? tTitle : prevEntry.title,
            content: tContent !== null ? tContent : prevEntry.content,
          },
        },
      };
    });

    setErrors((prev) => {
      const langErr = prev.langs?.[lang.code];
      if (!langErr) return prev;
      const nextLangErr: LangFieldErrors = { ...langErr };
      let changed = false;
      if (tTitle !== null && nextLangErr.title) {
        delete nextLangErr.title;
        changed = true;
      }
      if (tContent !== null && nextLangErr.content) {
        delete nextLangErr.content;
        changed = true;
      }
      if (!changed) return prev;

      const nextLangs = { ...prev.langs };
      if (Object.keys(nextLangErr).length === 0) {
        delete nextLangs[lang.code];
      } else {
        nextLangs[lang.code] = nextLangErr;
      }
      const next: TermsFormErrors = { ...prev };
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

  // [저장]
  const handleSave = () => {
    if (readOnly || busyRef.current) return;

    const check = ensureStillEditable();
    if (!check.ok) return;

    const checkConfirmRules =
      !isCreate &&
      check.freshVersion !== null &&
      termsStatus(check.freshVersion, check.freshSameType, check.freshToday) ===
        'scheduled';

    const validation = validateTermsForm(values, {
      checkConfirmRules,
      sameType: check.freshSameType,
      currentTmvid: isCreate ? null : check.freshVersion?.TMVID ?? null,
      today: check.freshToday,
    });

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

    const db = useDb.getState();
    const persisted = toPersistedFields(values);
    const normalized = normalizeValuesAfterSave(values);

    if (isCreate) {
      const codeExists = db.tables.NWD_CODE.some(
        (c) => c.GROUP_ID === 'termsType' && c.CODE === effectiveTermsType
      );
      if (!codeExists) {
        getMessageApi().error('연결할 대상을 찾을 수 없습니다.');
        saveState.setInvalid();
        return;
      }

      const newTmvid = db.nextId('TMV', 6);
      const maxVer = check.freshSameType.reduce(
        (acc, v) => (v.VERSION_NO > acc ? v.VERSION_NO : acc),
        0
      );
      const base = latestTermsVersion(check.freshSameType);

      db.insert('NWD_TERMS_VERSION', {
        TMVID: newTmvid,
        TERMS_TYPE: effectiveTermsType,
        VERSION_NO: maxVer + 1,
        CONFIRMYN: 'n',
        CONFIRMED_AT: null,
        CONFIRMED_BY: null,
        BASE_TMVID: base ? base.TMVID : null,
        USEYN: 'y',
        ...persisted,
      });

      setErrors({});
      setValues(normalized);
      setSavedSnapshot(normalized);
      setTranslatedLangs({});
      saveState.setSaved();
      justCreatedIdRef.current = newTmvid;
      onCreated(newTmvid);
      return;
    }

    if (!check.freshVersion) return;

    db.update('NWD_TERMS_VERSION', check.freshVersion.TMVID, persisted);
    setErrors({});
    setValues(normalized);
    setSavedSnapshot(normalized);
    setTranslatedLangs({});
    saveState.setSaved();
  };

  // [시행 확정]
  const handleConfirm = async () => {
    if (readOnly || busyRef.current) return;

    const check = ensureStillEditable();
    if (!check.ok) return;

    const validation = validateTermsForm(values, {
      checkConfirmRules: true,
      sameType: check.freshSameType,
      currentTmvid: isCreate ? null : check.freshVersion?.TMVID ?? null,
      today: check.freshToday,
    });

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

    const targetVersionNo = isCreate
      ? check.freshSameType.reduce(
          (acc, v) => (v.VERSION_NO > acc ? v.VERSION_NO : acc),
          0
        ) + 1
      : check.freshVersion!.VERSION_NO;

    const effectDateStr = ymdToDate(values.effectDay);
    const prevDayStr = dayjs(effectDateStr).subtract(1, 'day').format('YYYY-MM-DD');

    const currentActive =
      check.freshSameType.find(
        (v) =>
          termsStatus(v, check.freshSameType, check.freshToday) === 'active'
      ) ?? null;

    const lines: string[] = [];
    if (currentActive) {
      lines.push(
        `v${targetVersionNo} 버전을 ${effectDateStr}부터 시행하도록 확정할까요? 시행일이 되면 자동으로 시행 중이 되고, 지금 시행 중인 버전(v${currentActive.VERSION_NO})은 ${prevDayStr}에 종료됩니다.`
      );
    } else {
      lines.push(
        `v${targetVersionNo} 버전을 ${effectDateStr}부터 시행하도록 확정할까요? 이 종류의 첫 시행 버전입니다.`
      );
    }

    if (values.effectDay === check.freshToday) {
      lines.push(
        '시행일이 오늘이라 확정하면 바로 시행 중이 되고, 그 뒤에는 고칠 수 없습니다.'
      );
    }

    const diffDays = dayjs(effectDateStr).diff(
      dayjs(ymdToDate(check.freshToday)),
      'day'
    );
    if (diffDays < 7) {
      lines.push(
        '시행일까지 7일이 남지 않았습니다. 이용자 공지 기간을 확인하세요.'
      );
    }

    const missingForeignTabs = LANGS.filter(
      (lang) => lang.code !== 'kr' && isEditorEmpty(values.langs[lang.code].content)
    ).map((lang) => lang.tab);
    if (missingForeignTabs.length > 0) {
      lines.push(
        `번역하지 않은 언어: ${missingForeignTabs.join(', ')} — 그 언어 앱에는 국문 약관이 보입니다.`
      );
    }

    busyRef.current = true;
    try {
      const ok = await confirmDialog(
        <div className="terms-confirm-lines">
          {lines.map((line, idx) => (
            <p key={idx}>{line}</p>
          ))}
        </div>
      );
      if (!ok || !isMountedRef.current || !canEditRef.current) return;
    } finally {
      busyRef.current = false;
    }

    // 확인 후 다시 한 번 상태·규칙 검증 (확인 창 열린 사이 날짜 경과 방지)
    const recheck = ensureStillEditable();
    if (!recheck.ok) return;

    const revalidation = validateTermsForm(values, {
      checkConfirmRules: true,
      sameType: recheck.freshSameType,
      currentTmvid: isCreate ? null : recheck.freshVersion?.TMVID ?? null,
      today: recheck.freshToday,
    });
    if (!revalidation.valid) {
      setErrors(revalidation.errors);
      saveState.setInvalid();
      if (revalidation.firstErrorLang) {
        setActiveLang(revalidation.firstErrorLang);
      }
      pendingFocusRef.current = revalidation.firstFocus;
      setFocusTick((t) => t + 1);
      return;
    }

    const db = useDb.getState();
    const persisted = toPersistedFields(values);
    const normalized = normalizeValuesAfterSave(values);
    const confirmedAt = nowStr();
    const confirmedBy = useAuthStore.getState().session?.ADMIN_ID ?? 'admin';

    if (isCreate) {
      const codeExists = db.tables.NWD_CODE.some(
        (c) => c.GROUP_ID === 'termsType' && c.CODE === effectiveTermsType
      );
      if (!codeExists) {
        getMessageApi().error('연결할 대상을 찾을 수 없습니다.');
        return;
      }

      const newTmvid = db.nextId('TMV', 6);
      const maxVer = recheck.freshSameType.reduce(
        (acc, v) => (v.VERSION_NO > acc ? v.VERSION_NO : acc),
        0
      );
      const base = latestTermsVersion(recheck.freshSameType);

      db.insert('NWD_TERMS_VERSION', {
        TMVID: newTmvid,
        TERMS_TYPE: effectiveTermsType,
        VERSION_NO: maxVer + 1,
        CONFIRMYN: 'y',
        CONFIRMED_AT: confirmedAt,
        CONFIRMED_BY: confirmedBy,
        BASE_TMVID: base ? base.TMVID : null,
        USEYN: 'y',
        ...persisted,
      });

      setErrors({});
      setValues(normalized);
      setSavedSnapshot(normalized);
      setTranslatedLangs({});
      saveState.reset();
      justCreatedIdRef.current = newTmvid;
      onCreated(newTmvid);
      onStatusRefresh();
      getMessageApi().success('시행을 확정했습니다.');
      return;
    }

    if (!recheck.freshVersion) return;

    db.update('NWD_TERMS_VERSION', recheck.freshVersion.TMVID, {
      ...persisted,
      CONFIRMYN: 'y',
      CONFIRMED_AT: confirmedAt,
      CONFIRMED_BY: confirmedBy,
    });

    setErrors({});
    setValues(normalized);
    setSavedSnapshot(normalized);
    setTranslatedLangs({});
    saveState.reset();
    setTodayTick((t) => t + 1);
    onStatusRefresh();
    getMessageApi().success('시행을 확정했습니다.');
  };

  // [확정 취소]
  const handleCancelConfirm = async () => {
    if (readOnly || isCreate || !currentVersion || busyRef.current) return;

    const check = ensureStillEditable();
    if (!check.ok || !check.freshVersion) return;

    if (isDirty) {
      getMessageApi().warning('저장하지 않은 내용이 있습니다. 먼저 저장하세요.');
      return;
    }

    busyRef.current = true;
    try {
      const ok = await confirmDialog(
        `v${check.freshVersion.VERSION_NO} 버전의 시행 확정을 취소할까요? 작성 중으로 돌아가며 시행일이 되어도 시행되지 않습니다.`
      );
      if (!ok || !isMountedRef.current || !canEditRef.current) return;
    } finally {
      busyRef.current = false;
    }

    const recheck = ensureStillEditable();
    if (!recheck.ok || !recheck.freshVersion) return;

    useDb.getState().update('NWD_TERMS_VERSION', recheck.freshVersion.TMVID, {
      CONFIRMYN: 'n',
      CONFIRMED_AT: null,
      CONFIRMED_BY: null,
    });

    setErrors({});
    saveState.reset();
    setTodayTick((t) => t + 1);
    onStatusRefresh();
    getMessageApi().success('확정을 취소했습니다.');
  };

  // [삭제] (소프트 삭제 USEYN 'n', 복구 없음)
  const handleDelete = async () => {
    if (readOnly || isCreate || !currentVersion || busyRef.current) return;

    const check = ensureStillEditable();
    if (!check.ok || !check.freshVersion) return;

    const freshStatus = termsStatus(
      check.freshVersion,
      check.freshSameType,
      check.freshToday
    );

    const baseMsg = `v${check.freshVersion.VERSION_NO} 버전을 삭제할까요? 삭제한 버전은 목록의 상태 '삭제됨'에서 볼 수 있고 되살릴 수 없습니다.`;
    const confirmMsg =
      freshStatus === 'scheduled'
        ? `${baseMsg} 시행 예정이 취소되어 지금 버전이 계속 시행됩니다.`
        : baseMsg;

    busyRef.current = true;
    try {
      const ok = await confirmDialog(confirmMsg);
      if (!ok || !isMountedRef.current || !canEditRef.current) return;
    } finally {
      busyRef.current = false;
    }

    const recheck = ensureStillEditable();
    if (!recheck.ok || !recheck.freshVersion) return;

    useDb.getState().update('NWD_TERMS_VERSION', recheck.freshVersion.TMVID, {
      USEYN: 'n',
    });

    getMessageApi().success('삭제했습니다.');
    onBackToList();
  };

  // [취소]
  const handleCancel = async () => {
    if (isDirty) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    onBackToList();
  };

  // [이전 버전과 비교]
  const handleOpenPrevCompare = () => {
    if (!prevVersion) return;
    const useDraftRight = isCreate || (uiMode === 'edit' && isDirty);
    const right: TermsCompareRight = useDraftRight
      ? { draft: buildDraftForCompare(values), label: '입력 중인 내용(저장 전)' }
      : { id: currentVersion!.TMVID };

    setCompareState({
      open: true,
      leftId: prevVersion.TMVID,
      right,
    });
  };

  const panelTitle =
    uiMode === 'create'
      ? '약관 버전 등록'
      : uiMode === 'edit'
        ? '약관 버전 수정'
        : '약관 버전 보기';

  const effectDayId = `${idBase}-effect-day`;
  const summaryId = `${idBase}-change-summary`;

  return (
    <PagePanel title={panelTitle}>
      {/* 상태 줄 (폼 맨 위: 상태 태그 + 안내 + [이전 버전과 비교] + [새 버전 만들기]) */}
      <div className="terms-status-bar">
        <div className="terms-status-bar-left">
          <TermsStatusTag status={displayStatus} />
          <span className="terms-status-bar-text">{statusBannerText}</span>
        </div>

        <div className="terms-status-bar-actions">
          <Button disabled={!prevVersion} onClick={handleOpenPrevCompare}>
            이전 버전과 비교
          </Button>
          {!prevVersion && (
            <span className="terms-action-hint">이전 버전이 없습니다.</span>
          )}

          {!isCreate && displayStatus === 'active' && perm.update && (
            <>
              <Button
                type="primary"
                disabled={Boolean(createDisabledReason)}
                onClick={() => {
                  if (!createDisabledReason) {
                    onSwitchToCreate(effectiveTermsType);
                  }
                }}
              >
                새 버전 만들기
              </Button>
              {createDisabledReason && (
                <span className="terms-action-hint">{createDisabledReason}</span>
              )}
            </>
          )}
        </div>
      </div>

      {/* ID (R-03) */}
      <RecordIdRow label="ID" value={isCreate ? null : currentVersion?.TMVID ?? null} />

      <div className="terms-form-sections">
        {/* 기본 정보 */}
        <div className="sys-form-table">
          {/* 약관 종류 */}
          <div className="sys-form-row">
            <div className="sys-form-th">
              <span>약관 종류</span>
            </div>
            <div className="sys-form-td">
              <span>{termsTypeName}</span>
              {!typeActive && (
                <span className="terms-type-inactive">&nbsp;(사용 안 함)</span>
              )}
            </div>
          </div>

          {/* 버전 */}
          <div className="sys-form-row">
            <div className="sys-form-th">
              <span>버전</span>
            </div>
            <div className="sys-form-td">
              {isCreate
                ? `v${nextVersionNo} (저장 시 부여)`
                : `v${currentVersion?.VERSION_NO ?? ''}`}
            </div>
          </div>

          {/* 복사한 버전 */}
          <div className="sys-form-row">
            <div className="sys-form-th">
              <span>복사한 버전</span>
            </div>
            <div className="sys-form-td">
              {baseVersion
                ? `v${baseVersion.VERSION_NO}에서 복사`
                : '없음(빈 내용으로 시작)'}
            </div>
          </div>

          {/* 시행일 (필수) */}
          <div className="sys-form-row" ref={effectDayRowRef}>
            <div className="sys-form-th is-required">
              <label htmlFor={effectDayId}>시행일</label>
            </div>
            <div className="sys-form-td">
              <div className="sys-form-field">
                <DatePicker
                  id={effectDayId}
                  aria-label="시행일"
                  format="YYYY-MM-DD"
                  placeholder="YYYY-MM-DD"
                  value={parseYmd(values.effectDay)}
                  onChange={handleEffectDayChange}
                  disabled={readOnly}
                  status={errors.effectDay ? 'error' : undefined}
                  style={{ width: 160 }}
                />
                {errors.effectDay && (
                  <div className="sys-form-error" role="alert">
                    {errors.effectDay}
                  </div>
                )}
                <div className="sys-form-help">
                  시행일 0시부터 시행됩니다. 확정한 버전은 시행일이 되면 자동으로 시행 중이 되고 직전 버전은 종료됩니다.
                </div>
              </div>
            </div>
          </div>

          {/* 개정 요약 (선택, 500바이트) */}
          <div className="sys-form-row" ref={summaryRowRef}>
            <div className="sys-form-th">
              <label htmlFor={summaryId}>개정 요약</label>
            </div>
            <div className="sys-form-td">
              <div className="sys-form-field">
                <ByteLimitInput
                  ref={summaryInputRef}
                  id={summaryId}
                  aria-label="개정 요약"
                  textarea
                  rows={3}
                  maxBytes={500}
                  value={values.changeSummary}
                  onChange={handleSummaryChange}
                  disabled={readOnly}
                  status={errors.changeSummary ? 'error' : undefined}
                />
                {errors.changeSummary && (
                  <div className="sys-form-error" role="alert">
                    {errors.changeSummary}
                  </div>
                )}
                <div className="sys-form-help">
                  관리용 메모입니다. 앱에는 보이지 않습니다.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 다국어 (LangTabs mode='translate') */}
        <Card size="small" title="다국어" className="event-section-card">
          <LangTabs
            key={editorResetKey}
            mode="translate"
            activeLang={activeLang}
            onActiveLangChange={setActiveLang}
            disabled={readOnly}
            errorLangs={errorLangs}
            onTranslate={handleTranslate}
            render={(lang) => {
              const entry = values.langs[lang.code];
              const langErr = errors.langs?.[lang.code];
              const isForeign = lang.code !== 'kr';
              const titleInputId = `${idBase}-title-${lang.code}`;
              const titleEmpty = !entry.title.trim();
              const contentEmpty = isEditorEmpty(entry.content);

              return (
                <div className="terms-lang-pane">
                  {isForeign && translatedLangs[lang.code] && <MockTranslateNotice />}

                  <div className="sys-form-table">
                    {/* 약관 제목 */}
                    <div
                      className="sys-form-row"
                      ref={(el) => {
                        titleRowRefs.current[lang.code] = el;
                      }}
                    >
                      <div
                        className={`sys-form-th${!isForeign ? ' is-required' : ''}`}
                      >
                        <label htmlFor={titleInputId}>약관 제목</label>
                      </div>
                      <div className="sys-form-td">
                        <div className="sys-form-field">
                          <ByteLimitInput
                            ref={(el) => {
                              titleInputRefs.current[lang.code] = el;
                            }}
                            id={titleInputId}
                            maxBytes={200}
                            value={entry.title}
                            onChange={(nextVal) =>
                              handleLangFieldChange(lang.code, 'title', nextVal)
                            }
                            disabled={readOnly}
                            status={langErr?.title ? 'error' : undefined}
                          />
                          {langErr?.title && (
                            <div className="sys-form-error" role="alert">
                              {langErr.title}
                            </div>
                          )}
                          {isForeign && titleEmpty && (
                            <div className="sys-form-help">{EMPTY_LANG_NOTE}</div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 약관 본문 */}
                    <div
                      className="sys-form-row"
                      ref={(el) => {
                        contentRowRefs.current[lang.code] = el;
                      }}
                    >
                      <div
                        className={`sys-form-th${!isForeign ? ' is-required' : ''}`}
                      >
                        <span>약관 본문</span>
                      </div>
                      <div className="sys-form-td">
                        <div className="sys-form-field">
                          <WebEditor
                            value={entry.content}
                            onChange={(html) =>
                              handleLangFieldChange(lang.code, 'content', html)
                            }
                            minHeight={360}
                            disabled={readOnly}
                            status={langErr?.content ? 'error' : undefined}
                          />
                          {langErr?.content && (
                            <div className="sys-form-error" role="alert">
                              {langErr.content}
                            </div>
                          )}
                          {isForeign && contentEmpty && (
                            <div className="sys-form-help">{EMPTY_LANG_NOTE}</div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            }}
          />
        </Card>

        {/* 확정 정보 (확정된 버전만) */}
        {confirmedInfoText && (
          <div className="sys-form-table">
            <div className="sys-form-row">
              <div className="sys-form-th">
                <span>확정 정보</span>
              </div>
              <div className="sys-form-td">{confirmedInfoText}</div>
            </div>
          </div>
        )}
      </div>

      {/* 하단 버튼 (기획서 6.17절·trm.html 버튼 표 그대로) */}
      <FormFooter
        left={
          uiMode === 'edit' &&
          (displayStatus === 'draft' || displayStatus === 'scheduled') ? (
            <Button danger onClick={() => void handleDelete()}>
              삭제
            </Button>
          ) : undefined
        }
      >
        <Button onClick={() => void handleCancel()}>취소</Button>

        {uiMode === 'create' && (
          <>
            <Button onClick={() => void handleConfirm()}>시행 확정</Button>
            <SaveButton state={saveState.state} onClick={handleSave} />
          </>
        )}

        {uiMode === 'edit' && displayStatus === 'draft' && (
          <>
            <Button onClick={() => void handleConfirm()}>시행 확정</Button>
            <SaveButton state={saveState.state} onClick={handleSave} />
          </>
        )}

        {uiMode === 'edit' && displayStatus === 'scheduled' && (
          <>
            <Button onClick={() => void handleCancelConfirm()}>확정 취소</Button>
            <SaveButton state={saveState.state} onClick={handleSave} />
          </>
        )}
      </FormFooter>

      {/* TRM-01-P01 이전 버전과 비교 팝업 */}
      <TermsCompareModal
        open={compareState.open}
        onClose={() => setCompareState((prev) => ({ ...prev, open: false }))}
        versions={sameType}
        leftId={compareState.leftId}
        right={compareState.right}
      />
    </PagePanel>
  );
}
