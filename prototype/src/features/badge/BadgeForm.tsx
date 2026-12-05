import { Alert, Button, Card, Form, Input, InputNumber, Radio, type InputRef } from 'antd';
import type { TextAreaRef } from 'antd/es/input/TextArea';
import type { InputNumberRef } from 'rc-input-number';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePerm } from '../../app/permission';
import {
  confirmUnsaved,
  getMessageApi,
  useUnsavedGuard,
} from '../../app/unsaved';
import {
  ByteLimitInput,
  byteLength,
  bytesHint,
} from '../../components/ByteLimitInput';
import { FormFooter } from '../../components/FormFooter';
import { ImageUpload } from '../../components/ImageUpload';
import { LangTabs } from '../../components/LangTabs';
import { PagePanel } from '../../components/PagePanel';
import { PartnerSearchModal } from '../../components/PartnerSearchModal';
import { RecordIdRow } from '../../components/RecordIdRow';
import { SaveButton, useSaveState } from '../../components/SaveButton';
import { YmdRangeInput, isYmdRangeReversed } from '../../components/YmdRangeInput';
import { YnRadio } from '../../components/YnRadio';
import { useDb } from '../../data/db';
import type {
  GoodsType,
  LangCd,
  VjDgtBadgePolicy,
  VjDgtPartner,
  YN,
} from '../../data/types';
import { LANGS, type LangInfo } from '../../lib/langs';
import {
  formatMsg,
  isHttpUrl,
  LINK_FORMAT_MSG,
  requiredMsg,
} from '../../lib/messages';
import { TargetPartnerTable } from './TargetPartnerTable';

const FOREIGN_LANGS: readonly Exclude<LangCd, 'kr'>[] = ['en', 'jp', 'cn', 'zh'];
const BADGE_ICON_FORMATS = ['png', 'webp'] as const;

const EXPOSED_LANG_NAME_MSG = '노출하는 언어는 배지 명칭을 입력해야 합니다.';
const GOODS_URL_REQUIRED_MSG = '온라인 신청 URL을 입력하세요.';
const TARGET_PARTNERS_REQUIRED_MSG = '인증 대상 제휴처를 1곳 이상 추가하세요.';
const GOAL_COUNT_FORMAT_MSG = formatMsg('인증 목표(제휴처 수)', '1 이상 정수');
const REWARD_POINT_FORMAT_MSG = formatMsg('획득 보상 포인트', '0 이상 정수');
const MISSING_TARGET_MSG = '연결할 대상을 찾을 수 없습니다.';

type LangEntry = {
  registered: boolean;
  name: string;
  description: string;
  useYn: YN;
};

type BadgeFormValues = {
  langs: Record<LangCd, LangEntry>;
  missionYn: YN;
  stday: string | null;
  fnsday: string | null;
  goodsType: GoodsType;
  goodsUrl: string;
  goalCount: number | null;
  goalCountRaw: string;
  rewardPoint: number | null;
  rewardPointRaw: string;
  badgeImage: string | null;
  targetScope: 'all' | 'select';
  targetPartnerIds: string[];
  useYn: YN;
};

type LangFieldErrors = {
  name?: string;
};

type BadgeFormErrors = {
  langs?: Partial<Record<LangCd, LangFieldErrors>>;
  stday?: string;
  fnsday?: string;
  goodsUrl?: string;
  goalCount?: string;
  rewardPoint?: string;
  targetPartnerIds?: string;
};

type FocusTarget =
  | { type: 'langName'; lang: LangCd }
  | { type: 'period' }
  | { type: 'goodsUrl' }
  | { type: 'goalCount' }
  | { type: 'rewardPoint' }
  | { type: 'targetPartnerIds' };

function buildInitialValues(policy: VjDgtBadgePolicy | null): BadgeFormValues {
  if (!policy) {
    return {
      langs: {
        kr: { registered: true, name: '', description: '', useYn: 'y' },
        en: { registered: false, name: '', description: '', useYn: 'n' },
        jp: { registered: false, name: '', description: '', useYn: 'n' },
        cn: { registered: false, name: '', description: '', useYn: 'n' },
        zh: { registered: false, name: '', description: '', useYn: 'n' },
      },
      missionYn: 'n',
      stday: null,
      fnsday: null,
      goodsType: 'none',
      goodsUrl: '',
      goalCount: null,
      goalCountRaw: '',
      rewardPoint: 0,
      rewardPointRaw: '0',
      badgeImage: null,
      targetScope: 'all',
      targetPartnerIds: [],
      useYn: 'y',
    };
  }

  const buildForeign = (
    name: string | null,
    description: string | null,
    useYn: YN
  ): LangEntry => {
    const isRegistered = Boolean(name && name.trim());
    if (!isRegistered) {
      return { registered: false, name: '', description: '', useYn: 'n' };
    }
    return {
      registered: true,
      name: name ?? '',
      description: description ?? '',
      useYn,
    };
  };

  return {
    langs: {
      kr: {
        registered: true,
        name: policy.BADGE_NAME_KR ?? '',
        description: policy.DETAIL_DESCRIPTION_KR ?? '',
        useYn: policy.USEYN_KR,
      },
      en: buildForeign(
        policy.BADGE_NAME_EN,
        policy.DETAIL_DESCRIPTION_EN,
        policy.USEYN_EN
      ),
      jp: buildForeign(
        policy.BADGE_NAME_JP,
        policy.DETAIL_DESCRIPTION_JP,
        policy.USEYN_JP
      ),
      cn: buildForeign(
        policy.BADGE_NAME_CN,
        policy.DETAIL_DESCRIPTION_CN,
        policy.USEYN_CN
      ),
      zh: buildForeign(
        policy.BADGE_NAME_ZH,
        policy.DETAIL_DESCRIPTION_ZH,
        policy.USEYN_ZH
      ),
    },
    missionYn: policy.MISSIONYN,
    stday: policy.STDAY,
    fnsday: policy.FNSDAY,
    goodsType: policy.GOODS_TYPE,
    goodsUrl: policy.GOODS_URL ?? '',
    goalCount: policy.GOAL_COUNT,
    goalCountRaw: String(policy.GOAL_COUNT),
    rewardPoint: policy.REWARDPOINT,
    rewardPointRaw: String(policy.REWARDPOINT),
    badgeImage: policy.BADGE_IMAGE,
    targetScope: policy.TARGET_SCOPE,
    targetPartnerIds: [...policy.TARGET_PARTNERIDS],
    useYn: policy.USEYN,
  };
}

function isSameValues(a: BadgeFormValues, b: BadgeFormValues): boolean {
  if (
    a.missionYn !== b.missionYn ||
    a.stday !== b.stday ||
    a.fnsday !== b.fnsday ||
    a.goodsType !== b.goodsType ||
    a.goalCount !== b.goalCount ||
    a.goalCountRaw.trim() !== b.goalCountRaw.trim() ||
    a.rewardPoint !== b.rewardPoint ||
    a.rewardPointRaw.trim() !== b.rewardPointRaw.trim() ||
    a.badgeImage !== b.badgeImage ||
    a.targetScope !== b.targetScope ||
    a.useYn !== b.useYn
  ) {
    return false;
  }

  if (a.goodsType === 'online' && a.goodsUrl !== b.goodsUrl) {
    return false;
  }

  if (a.targetScope === 'select') {
    if (a.targetPartnerIds.length !== b.targetPartnerIds.length) return false;
    for (let i = 0; i < a.targetPartnerIds.length; i++) {
      if (a.targetPartnerIds[i] !== b.targetPartnerIds[i]) return false;
    }
  }

  for (const lang of LANGS) {
    const ea = a.langs[lang.code];
    const eb = b.langs[lang.code];
    if (ea.registered !== eb.registered) return false;
    if (!ea.registered && !eb.registered) continue;
    if (
      ea.name !== eb.name ||
      ea.description !== eb.description ||
      ea.useYn !== eb.useYn
    ) {
      return false;
    }
  }

  return true;
}

/** 1 이상 정수만 키 입력 허용 (0·음수·소수 입력 막음, CR-33, Q-BDG-01) */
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

/** 0 이상 정수만 키 입력 허용 (음수·소수 입력 막음, CR-33, Q-BDG-01) */
function handleNonNegIntKeyDown(
  e: React.KeyboardEvent<HTMLInputElement>
): void {
  if (e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing) return;
  if (e.key.length > 1) return;
  if (!/^[0-9]$/.test(e.key)) {
    e.preventDefault();
  }
}

/** 엄격한 정수 파싱(음수·소수·문자 거부) */
function parseStrictInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num)) return null;
  return num;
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

const COPY_NAME_SUFFIX = ' (복사)';

/**
 * [복사해서 등록] 초기값 (D-31①, T28)
 * - 저장된 원본 값을 그대로 복사하되 국문 명칭 뒤에 ' (복사)'를 붙인다(200바이트를 넘으면 붙이지 않음)
 * - 사용여부는 Y로 둔다. ID·등록·수정 일시는 새 등록과 같이 저장 때 정해진다.
 */
function buildCopyValues(source: VjDgtBadgePolicy): BadgeFormValues {
  const base = buildInitialValues(source);
  const copiedName = `${base.langs.kr.name}${COPY_NAME_SUFFIX}`;
  return {
    ...base,
    langs: {
      ...base.langs,
      kr: {
        ...base.langs.kr,
        name: byteLength(copiedName) > 200 ? base.langs.kr.name : copiedName,
      },
    },
    useYn: 'y',
  };
}

export type BadgeFormProps = {
  mode: 'create' | 'edit';
  badgeId: string | null;
  /** 등록 모드에서 [복사해서 등록]으로 열었을 때의 원본 BADGEID */
  copyFromId?: string | null;
  onBackToList: () => void;
  onCreated: (newBadgeId: string) => void;
  /** [복사해서 등록] 진행(원본 BADGEID) */
  onCopy?: (sourceBadgeId: string) => void;
};

/**
 * BDG-02 배지 정책 등록·수정 (기획서 6.9절, 6.3절 copy 다국어, bdg.html BDG-02)
 */
export function BadgeForm({
  mode,
  badgeId,
  copyFromId = null,
  onBackToList,
  onCreated,
  onCopy,
}: BadgeFormProps) {
  const perm = usePerm();
  const canEdit = perm.update;

  const policies = useDb((s) => s.tables.VJ_DGT_BADGE_POLICY);
  const targetPolicy = useMemo(
    () =>
      mode === 'edit' && badgeId
        ? policies.find((p) => p.BADGEID === badgeId) ?? null
        : null,
    [mode, badgeId, policies]
  );

  // 복사해서 등록: 저장된 원본 값으로 초기값을 만들고, 처음부터 '저장하지 않은 입력'으로 본다
  const copySource = useMemo(
    () =>
      mode === 'create' && copyFromId
        ? policies.find((p) => p.BADGEID === copyFromId) ?? null
        : null,
    [mode, copyFromId, policies]
  );
  const [copiedFromName] = useState<string | null>(
    () => copySource?.BADGE_NAME_KR ?? null
  );

  const [values, setValues] = useState<BadgeFormValues>(() =>
    copySource ? buildCopyValues(copySource) : buildInitialValues(targetPolicy)
  );
  const [savedSnapshot, setSavedSnapshot] = useState<BadgeFormValues>(() =>
    buildInitialValues(targetPolicy)
  );
  const [activeLang, setActiveLang] = useState<LangCd>('kr');
  const [errors, setErrors] = useState<BadgeFormErrors>({});
  const [partnerModalOpen, setPartnerModalOpen] = useState(false);
  const [numInputEpoch, setNumInputEpoch] = useState(0);
  const saveState = useSaveState();

  const idBase = useId();
  const missionYnInputId = `${idBase}-missionYn`;
  const stdayInputId = `${idBase}-stday`;
  const fnsdayInputId = `${idBase}-fnsday`;
  const goodsTypeInputId = `${idBase}-goodsType`;
  const goodsUrlInputId = `${idBase}-goodsUrl`;
  const goalCountInputId = `${idBase}-goalCount`;
  const rewardPointInputId = `${idBase}-rewardPoint`;
  const targetScopeInputId = `${idBase}-targetScope`;
  const useYnInputId = `${idBase}-useYn`;

  const nameRefs = useRef<Partial<Record<LangCd, InputRef | TextAreaRef | null>>>(
    {}
  );
  const periodWrapRef = useRef<HTMLDivElement>(null);
  const goodsUrlRef = useRef<InputRef | TextAreaRef>(null);
  const goalCountRef = useRef<InputNumberRef>(null);
  const rewardPointRef = useRef<InputNumberRef>(null);
  const targetPartnerWrapRef = useRef<HTMLDivElement>(null);

  const pendingFocusRef = useRef<FocusTarget | null>(null);
  const [focusTick, setFocusTick] = useState(0);

  // 수정 권한이 사라지면 제휴처 검색 팝업을 닫음
  useEffect(() => {
    if (!canEdit && partnerModalOpen) {
      setPartnerModalOpen(false);
    }
  }, [canEdit, partnerModalOpen]);

  useEffect(() => {
    const target = pendingFocusRef.current;
    if (!target) return;
    pendingFocusRef.current = null;

    const rafId = window.requestAnimationFrame(() => {
      if (target.type === 'langName') {
        focusAndScrollInput(nameRefs.current[target.lang] ?? null);
      } else if (target.type === 'period') {
        periodWrapRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      } else if (target.type === 'goodsUrl') {
        focusAndScrollInput(goodsUrlRef.current);
      } else if (target.type === 'goalCount') {
        focusAndScrollInputNumber(goalCountRef.current);
      } else if (target.type === 'rewardPoint') {
        focusAndScrollInputNumber(rewardPointRef.current);
      } else if (target.type === 'targetPartnerIds') {
        targetPartnerWrapRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [focusTick]);

  const isDirty = canEdit && !isSameValues(values, savedSnapshot);
  useUnsavedGuard(isDirty);

  const errorLangs = useMemo<LangCd[]>(
    () =>
      LANGS.map((l) => l.code).filter((code) => Boolean(errors.langs?.[code]?.name)),
    [errors.langs]
  );

  const registeredMap = useMemo<Record<LangCd, boolean>>(
    () => ({
      kr: true,
      en: values.langs.en.registered,
      jp: values.langs.jp.registered,
      cn: values.langs.cn.registered,
      zh: values.langs.zh.registered,
    }),
    [values.langs]
  );

  const canRegisterForeign = values.langs.kr.name.trim().length > 0;

  const updateLangField = <K extends 'name' | 'description' | 'useYn'>(
    langCode: LangCd,
    field: K,
    nextValue: LangEntry[K]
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
      const nextLangErr: LangFieldErrors = { ...langErr };

      if (field === 'name' && nextLangErr.name) {
        delete nextLangErr.name;
        changed = true;
      }
      if (
        field === 'useYn' &&
        langCode !== 'kr' &&
        nextValue === 'n' &&
        nextLangErr.name === EXPOSED_LANG_NAME_MSG
      ) {
        delete nextLangErr.name;
        changed = true;
      }

      if (!changed) return prev;

      const nextLangs = { ...prev.langs };
      if (!nextLangErr.name) {
        delete nextLangs[langCode];
      } else {
        nextLangs[langCode] = nextLangErr;
      }
      return { ...prev, langs: nextLangs };
    });

    saveState.reset();
  };

  const handleRegisterForeign = (lang: LangInfo) => {
    if (!canEdit || lang.code === 'kr' || !canRegisterForeign) return;
    setValues((prev) => ({
      ...prev,
      langs: {
        ...prev.langs,
        [lang.code]: {
          registered: true,
          name: prev.langs.kr.name,
          description: prev.langs.kr.description,
          useYn: 'y',
        },
      },
    }));
    saveState.reset();
  };

  const updateField = <K extends Exclude<keyof BadgeFormValues, 'langs'>>(
    field: K,
    nextValue: BadgeFormValues[K]
  ) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    if (field === 'goodsUrl') {
      setErrors((prev) => {
        if (!prev.goodsUrl) return prev;
        const next = { ...prev };
        delete next.goodsUrl;
        return next;
      });
    }
    saveState.reset();
  };

  const handlePeriodChange = (nextStart: string | null, nextEnd: string | null) => {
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

  const handleGoodsTypeChange = (nextGoodsType: GoodsType) => {
    setValues((prev) => ({ ...prev, goodsType: nextGoodsType }));
    if (nextGoodsType !== 'online') {
      setErrors((prev) => {
        if (!prev.goodsUrl) return prev;
        const next = { ...prev };
        delete next.goodsUrl;
        return next;
      });
    }
    saveState.reset();
  };

  const clearNumberError = (field: 'goalCount' | 'rewardPoint') => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleGoalCountChange = (val: number | null) => {
    if (val !== null && (!Number.isInteger(val) || val < 1)) {
      return;
    }
    setValues((prev) => ({
      ...prev,
      goalCount: val,
      goalCountRaw: val == null ? '' : String(val),
    }));
    clearNumberError('goalCount');
    saveState.reset();
  };

  const handleGoalCountInput = (raw: string) => {
    setValues((prev) => ({
      ...prev,
      goalCountRaw: raw,
    }));
    clearNumberError('goalCount');
    saveState.reset();
  };

  const handleGoalCountPressEnter = () => {
    setValues((prev) => ({
      ...prev,
      goalCountRaw: prev.goalCount == null ? '' : String(prev.goalCount),
    }));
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

  // Q-BDG-03: '지정' → '전체' → '지정' 전환 시 저장 전까지 고른 목록을 유지
  const handleTargetScopeChange = (nextScope: 'all' | 'select') => {
    setValues((prev) => ({ ...prev, targetScope: nextScope }));
    if (nextScope === 'all') {
      setErrors((prev) => {
        if (!prev.targetPartnerIds) return prev;
        const next = { ...prev };
        delete next.targetPartnerIds;
        return next;
      });
    }
    saveState.reset();
  };

  const handleAddPartners = (picked: VjDgtPartner[]) => {
    if (picked.length === 0) return;
    setValues((prev) => {
      const existing = new Set(prev.targetPartnerIds);
      const added = picked
        .map((p) => p.PARTNERID)
        .filter((id) => !existing.has(id));
      if (added.length === 0) return prev;
      return {
        ...prev,
        targetPartnerIds: [...prev.targetPartnerIds, ...added],
      };
    });
    setErrors((prev) => {
      if (!prev.targetPartnerIds) return prev;
      const next = { ...prev };
      delete next.targetPartnerIds;
      return next;
    });
    saveState.reset();
  };

  const handleRemovePartner = (partnerIdToRemove: string) => {
    if (!canEdit) return;
    setValues((prev) => ({
      ...prev,
      targetPartnerIds: prev.targetPartnerIds.filter(
        (id) => id !== partnerIdToRemove
      ),
    }));
    saveState.reset();
  };

  const handleSave = () => {
    if (!canEdit) return;

    const nextLangErrors: Partial<Record<LangCd, LangFieldErrors>> = {};
    const nextErrors: BadgeFormErrors = {};

    // 1. 국문 배지 명칭 (필수, 200바이트)
    const krName = values.langs.kr.name;
    const krNameTrimmed = krName.trim();
    if (!krNameTrimmed) {
      nextLangErrors.kr = { name: requiredMsg('배지 명칭', 'input') };
    } else if (byteLength(krName) > 200) {
      nextLangErrors.kr = {
        name: `최대 200 byte(${bytesHint(200)})까지 입력할 수 있습니다.`,
      };
    }

    // 2. 등록된 외국어 검증 (노출 Y면 명칭 필수 D-14⑤·Q-BDG-02, 200바이트)
    for (const code of FOREIGN_LANGS) {
      const entry = values.langs[code];
      if (!entry.registered) continue;
      const trimmed = entry.name.trim();
      if (entry.useYn === 'y' && !trimmed) {
        nextLangErrors[code] = { name: EXPOSED_LANG_NAME_MSG };
      } else if (byteLength(entry.name) > 200) {
        nextLangErrors[code] = {
          name: `최대 200 byte(${bytesHint(200)})까지 입력할 수 있습니다.`,
        };
      }
    }

    if (Object.keys(nextLangErrors).length > 0) {
      nextErrors.langs = nextLangErrors;
    }

    // 3. 획득 유효 기간 (항상 필수, 시작일 ≤ 종료일)
    if (!values.stday) {
      nextErrors.stday = requiredMsg('획득 유효 기간 시작일', 'input');
    }
    if (!values.fnsday) {
      nextErrors.fnsday = requiredMsg('획득 유효 기간 종료일', 'input');
    }
    const periodReversed = isYmdRangeReversed(values.stday, values.fnsday);

    // 4. 온라인 신청 URL (상품 제공이 '온라인 신청'일 때 필수, http(s)://, 500바이트)
    const trimmedGoodsUrl = values.goodsUrl.trim();
    if (values.goodsType === 'online') {
      if (!trimmedGoodsUrl) {
        nextErrors.goodsUrl = GOODS_URL_REQUIRED_MSG;
      } else if (!isHttpUrl(trimmedGoodsUrl)) {
        nextErrors.goodsUrl = LINK_FORMAT_MSG;
      } else if (byteLength(values.goodsUrl) > 500) {
        nextErrors.goodsUrl = `최대 500 byte(${bytesHint(500)})까지 입력할 수 있습니다.`;
      }
    }

    // 5. 인증 목표(제휴처 수) (필수, 1 이상 정수, CR-33·Q-BDG-01·D-27②)
    const goalTrimmed = values.goalCountRaw.trim();
    let parsedGoalCount: number | null = null;
    if (!goalTrimmed) {
      nextErrors.goalCount = requiredMsg('인증 목표(제휴처 수)', 'input');
    } else {
      const parsed = parseStrictInt(goalTrimmed);
      if (parsed == null || parsed < 1) {
        nextErrors.goalCount = GOAL_COUNT_FORMAT_MSG;
      } else {
        parsedGoalCount = parsed;
      }
    }

    // 6. 획득 보상 포인트 (필수, 0 이상 정수, CR-33·Q-BDG-01)
    const rewardTrimmed = values.rewardPointRaw.trim();
    let parsedRewardPoint: number | null = null;
    if (!rewardTrimmed) {
      nextErrors.rewardPoint = requiredMsg('획득 보상 포인트', 'input');
    } else {
      const parsed = parseStrictInt(rewardTrimmed);
      if (parsed == null || parsed < 0) {
        nextErrors.rewardPoint = REWARD_POINT_FORMAT_MSG;
      } else {
        parsedRewardPoint = parsed;
      }
    }

    // 7. 인증 대상 제휴처 ('지정'이면 1곳 이상 필수)
    if (
      values.targetScope === 'select' &&
      values.targetPartnerIds.length === 0
    ) {
      nextErrors.targetPartnerIds = TARGET_PARTNERS_REQUIRED_MSG;
    }

    const hasErrors =
      Object.keys(nextLangErrors).length > 0 ||
      Boolean(nextErrors.stday) ||
      Boolean(nextErrors.fnsday) ||
      periodReversed ||
      Boolean(nextErrors.goodsUrl) ||
      Boolean(nextErrors.goalCount) ||
      Boolean(nextErrors.rewardPoint) ||
      Boolean(nextErrors.targetPartnerIds);

    if (hasErrors) {
      setErrors(nextErrors);
      saveState.setInvalid();

      // 첫 오류로 이동 (다국어 탭에 있으면 첫 오류 탭으로 전환 — R-07, D-15⑥)
      const firstErrLang = LANGS.map((l) => l.code).find((code) =>
        Boolean(nextLangErrors[code]?.name)
      );

      if (firstErrLang) {
        setActiveLang(firstErrLang);
        pendingFocusRef.current = { type: 'langName', lang: firstErrLang };
      } else if (nextErrors.stday || nextErrors.fnsday || periodReversed) {
        pendingFocusRef.current = { type: 'period' };
      } else if (nextErrors.goodsUrl) {
        pendingFocusRef.current = { type: 'goodsUrl' };
      } else if (nextErrors.goalCount) {
        pendingFocusRef.current = { type: 'goalCount' };
      } else if (nextErrors.rewardPoint) {
        pendingFocusRef.current = { type: 'rewardPoint' };
      } else if (nextErrors.targetPartnerIds) {
        pendingFocusRef.current = { type: 'targetPartnerIds' };
      }
      setFocusTick((t) => t + 1);
      return;
    }

    const db = useDb.getState();

    // F-10 존재 확인: 지정 제휴처 ID가 모두 VJ_DGT_PARTNERS에 있는지 검사
    const savedTargetPartnerIds =
      values.targetScope === 'select' ? [...values.targetPartnerIds] : [];

    if (savedTargetPartnerIds.length > 0) {
      const existingPartnerIds = new Set(
        db.tables.VJ_DGT_PARTNERS.map((p) => p.PARTNERID)
      );
      const hasMissing = savedTargetPartnerIds.some(
        (pid) => !existingPartnerIds.has(pid)
      );
      if (hasMissing) {
        getMessageApi().error(MISSING_TARGET_MSG);
        saveState.setInvalid();
        return;
      }
    }

    if (
      mode === 'edit' &&
      (!badgeId ||
        !db.tables.VJ_DGT_BADGE_POLICY.some((p) => p.BADGEID === badgeId))
    ) {
      getMessageApi().error(MISSING_TARGET_MSG);
      saveState.setInvalid();
      return;
    }

    // 다국어 정규화: 미등록 언어 및 명칭 없이 노출 N으로 저장한 외국어는 null / 'n'
    const krDescSaved = values.langs.kr.description.trim()
      ? values.langs.kr.description.trim()
      : null;

    const normalizeForeign = (code: Exclude<LangCd, 'kr'>) => {
      const entry = values.langs[code];
      const trimmedName = entry.name.trim();
      if (!entry.registered || !trimmedName) {
        return {
          name: null as string | null,
          description: null as string | null,
          useYn: 'n' as YN,
          formEntry: {
            registered: false,
            name: '',
            description: '',
            useYn: 'n' as YN,
          },
        };
      }
      const savedDesc = entry.description.trim() ? entry.description.trim() : null;
      return {
        name: trimmedName,
        description: savedDesc,
        useYn: entry.useYn,
        formEntry: {
          registered: true,
          name: trimmedName,
          description: savedDesc ?? '',
          useYn: entry.useYn,
        },
      };
    };

    const enSaved = normalizeForeign('en');
    const jpSaved = normalizeForeign('jp');
    const cnSaved = normalizeForeign('cn');
    const zhSaved = normalizeForeign('zh');

    const savedGoodsUrl =
      values.goodsType === 'online' ? trimmedGoodsUrl : null;

    const payload = {
      BADGE_NAME_KR: krNameTrimmed,
      BADGE_NAME_EN: enSaved.name,
      BADGE_NAME_JP: jpSaved.name,
      BADGE_NAME_CN: cnSaved.name,
      BADGE_NAME_ZH: zhSaved.name,
      DETAIL_DESCRIPTION_KR: krDescSaved,
      DETAIL_DESCRIPTION_EN: enSaved.description,
      DETAIL_DESCRIPTION_JP: jpSaved.description,
      DETAIL_DESCRIPTION_CN: cnSaved.description,
      DETAIL_DESCRIPTION_ZH: zhSaved.description,
      USEYN_KR: values.langs.kr.useYn,
      USEYN_EN: enSaved.useYn,
      USEYN_JP: jpSaved.useYn,
      USEYN_CN: cnSaved.useYn,
      USEYN_ZH: zhSaved.useYn,
      MISSIONYN: values.missionYn,
      STDAY: values.stday!,
      FNSDAY: values.fnsday!,
      GOODS_TYPE: values.goodsType,
      GOODS_URL: savedGoodsUrl,
      GOAL_COUNT: parsedGoalCount!,
      REWARDPOINT: parsedRewardPoint!,
      BADGE_IMAGE: values.badgeImage,
      TARGET_SCOPE: values.targetScope,
      TARGET_PARTNERIDS: savedTargetPartnerIds,
      USEYN: values.useYn,
    };

    const nextGoalRaw = String(parsedGoalCount!);
    const nextRewardRaw = String(parsedRewardPoint!);
    const needNumSync =
      values.goalCountRaw !== nextGoalRaw ||
      values.rewardPointRaw !== nextRewardRaw;

    const nextSavedValues: BadgeFormValues = {
      langs: {
        kr: {
          registered: true,
          name: krNameTrimmed,
          description: krDescSaved ?? '',
          useYn: values.langs.kr.useYn,
        },
        en: enSaved.formEntry,
        jp: jpSaved.formEntry,
        cn: cnSaved.formEntry,
        zh: zhSaved.formEntry,
      },
      missionYn: values.missionYn,
      stday: values.stday,
      fnsday: values.fnsday,
      goodsType: values.goodsType,
      goodsUrl: savedGoodsUrl ?? '',
      goalCount: parsedGoalCount!,
      goalCountRaw: nextGoalRaw,
      rewardPoint: parsedRewardPoint!,
      rewardPointRaw: nextRewardRaw,
      badgeImage: values.badgeImage,
      targetScope: values.targetScope,
      targetPartnerIds: savedTargetPartnerIds,
      useYn: values.useYn,
    };

    if (mode === 'create') {
      const newId = db.nextId('BDG', 6);
      db.insert('VJ_DGT_BADGE_POLICY', {
        BADGEID: newId,
        ...payload,
      });

      setErrors({});
      setValues(nextSavedValues);
      setSavedSnapshot(nextSavedValues);
      if (needNumSync) setNumInputEpoch((e) => e + 1);
      saveState.setSaved();
      onCreated(newId);
    } else if (badgeId) {
      db.update('VJ_DGT_BADGE_POLICY', badgeId, payload);

      setErrors({});
      setValues(nextSavedValues);
      setSavedSnapshot(nextSavedValues);
      if (needNumSync) setNumInputEpoch((e) => e + 1);
      saveState.setSaved();
    }
  };

  const handleCancel = async () => {
    if (isDirty) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    onBackToList();
  };

  // [복사해서 등록] — 저장하지 않은 변경이 있으면 R-10 확인 뒤 저장된 원본으로 복사 (D-31①)
  const handleCopy = async () => {
    if (!canEdit || mode !== 'edit' || !badgeId || !onCopy) return;
    if (isDirty) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    onCopy(badgeId);
  };

  const panelTitle = mode === 'create' ? '배지 정책 등록' : '배지 정책 수정';
  const showCopyNotice = mode === 'create' && copiedFromName !== null;

  return (
    <PagePanel title={panelTitle}>
      {showCopyNotice && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message={`'${copiedFromName}' 배지를 복사했습니다. [저장]해야 새 배지로 등록됩니다.`}
        />
      )}
      <RecordIdRow label="ID" value={mode === 'edit' ? badgeId : null} />

      <Form component="div" disabled={!canEdit} className="sys-antd-form">
        <div className="event-form-sections">
          {/* 1. 다국어 */}
          <Card size="small" title="다국어" className="event-section-card">
            <LangTabs
              mode="copy"
              registered={registeredMap}
              canRegister={canRegisterForeign}
              onRegister={handleRegisterForeign}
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
                    {/* 배지 명칭 */}
                    <div className="sys-form-row">
                      <div
                        className={`sys-form-th${lang.code === 'kr' ? ' is-required' : ''}`}
                      >
                        <label htmlFor={nameInputId}>배지 명칭</label>
                      </div>
                      <div className="sys-form-td">
                        <div className="sys-form-field">
                          <ByteLimitInput
                            ref={(el) => {
                              nameRefs.current[lang.code] = el;
                            }}
                            id={nameInputId}
                            value={entry.name}
                            onChange={(v) =>
                              updateLangField(lang.code, 'name', v)
                            }
                            maxBytes={200}
                            status={langErr?.name ? 'error' : undefined}
                            disabled={!canEdit}
                          />
                          {langErr?.name && (
                            <div className="sys-form-error" role="alert">
                              {langErr.name}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 배지 상세 설명 */}
                    <div className="sys-form-row">
                      <div className="sys-form-th">
                        <label htmlFor={descInputId}>배지 상세 설명</label>
                      </div>
                      <div className="sys-form-td">
                        <div className="sys-form-field">
                          <Input.TextArea
                            id={descInputId}
                            rows={4}
                            value={entry.description}
                            onChange={(e) =>
                              updateLangField(
                                lang.code,
                                'description',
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

          {/* 2. 미션 / 유효기간 */}
          <Card
            size="small"
            title="미션 / 유효기간"
            className="event-section-card"
          >
            <div className="sys-form-table">
              {/* 미션 배지 여부 */}
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <label htmlFor={missionYnInputId}>미션 배지 여부</label>
                </div>
                <div className="sys-form-td">
                  <YnRadio
                    id={missionYnInputId}
                    aria-label="미션 배지 여부"
                    value={values.missionYn}
                    onChange={(v) => updateField('missionYn', v)}
                    disabled={!canEdit}
                  />
                </div>
              </div>

              {/* 획득 유효 기간 시작 / 종료 */}
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <label htmlFor={stdayInputId}>
                    획득 유효 기간 시작 / 종료
                  </label>
                </div>
                <div className="sys-form-td" ref={periodWrapRef}>
                  <div className="sys-form-field">
                    <YmdRangeInput
                      start={values.stday}
                      end={values.fnsday}
                      onChange={handlePeriodChange}
                      disabled={!canEdit}
                      startLabel="획득 유효 기간 시작일"
                      endLabel="획득 유효 기간 종료일"
                      startId={stdayInputId}
                      endId={fnsdayInputId}
                      startError={errors.stday}
                      endError={errors.fnsday}
                    />
                    <div className="sys-form-help">
                      이 기간 안에서만 발급됩니다.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* 3. 보상 */}
          <Card size="small" title="보상" className="event-section-card">
            <div className="sys-form-table">
              {/* 상품 제공 */}
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <label htmlFor={goodsTypeInputId}>상품 제공</label>
                </div>
                <div className="sys-form-td">
                  <Radio.Group
                    id={goodsTypeInputId}
                    aria-label="상품 제공"
                    value={values.goodsType}
                    onChange={(e) =>
                      handleGoodsTypeChange(e.target.value as GoodsType)
                    }
                    disabled={!canEdit}
                  >
                    <Radio value="none">미제공</Radio>
                    <Radio value="offline">오프라인 수령</Radio>
                    <Radio value="online">온라인 신청</Radio>
                  </Radio.Group>
                </div>
              </div>

              {/* 온라인 신청 URL (온라인 신청일 때만 표시) */}
              {values.goodsType === 'online' && (
                <div className="sys-form-row">
                  <div className="sys-form-th is-required">
                    <label htmlFor={goodsUrlInputId}>온라인 신청 URL</label>
                  </div>
                  <div className="sys-form-td">
                    <div className="sys-form-field">
                      <ByteLimitInput
                        ref={goodsUrlRef}
                        id={goodsUrlInputId}
                        value={values.goodsUrl}
                        onChange={(v) => updateField('goodsUrl', v)}
                        maxBytes={500}
                        placeholder="https://"
                        status={errors.goodsUrl ? 'error' : undefined}
                        disabled={!canEdit}
                      />
                      {errors.goodsUrl && (
                        <div className="sys-form-error" role="alert">
                          {errors.goodsUrl}
                        </div>
                      )}
                      <div className="sys-form-help">
                        앱 신청 버튼이 새 창으로 열립니다.
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 인증 목표(제휴처 수) */}
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <label htmlFor={goalCountInputId}>인증 목표(제휴처 수)</label>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field">
                    <div className="sys-form-inline">
                      <InputNumber<number>
                        key={`goal-${numInputEpoch}`}
                        ref={goalCountRef}
                        id={goalCountInputId}
                        aria-label="인증 목표(제휴처 수)"
                        min={1}
                        step={1}
                        precision={0}
                        changeOnWheel={false}
                        changeOnBlur={false}
                        value={values.goalCount}
                        status={errors.goalCount ? 'error' : undefined}
                        onKeyDown={handlePositiveIntKeyDown}
                        onChange={handleGoalCountChange}
                        onInput={handleGoalCountInput}
                        onPressEnter={handleGoalCountPressEnter}
                        disabled={!canEdit}
                        style={{ width: 140 }}
                      />
                      <span className="partner-unit-text">곳</span>
                    </div>
                    {errors.goalCount && (
                      <div className="sys-form-error" role="alert">
                        {errors.goalCount}
                      </div>
                    )}
                    <div className="sys-form-help">
                      같은 제휴처를 여러 번 인증해도 1곳으로 셉니다.
                    </div>
                  </div>
                </div>
              </div>

              {/* 획득 보상 포인트 */}
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <label htmlFor={rewardPointInputId}>획득 보상 포인트</label>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field">
                    <div className="sys-form-inline">
                      <InputNumber<number>
                        key={`reward-${numInputEpoch}`}
                        ref={rewardPointRef}
                        id={rewardPointInputId}
                        aria-label="획득 보상 포인트"
                        min={0}
                        step={1}
                        precision={0}
                        changeOnWheel={false}
                        changeOnBlur={false}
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

              {/* 배지 아이콘 이미지 */}
              <div className="sys-form-row">
                <div className="sys-form-th">
                  <span>배지 아이콘 이미지</span>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field">
                    <ImageUpload
                      value={values.badgeImage}
                      onChange={(v) => updateField('badgeImage', v)}
                      accept={BADGE_ICON_FORMATS}
                      maxSizeMB={5}
                      recommend={{
                        width: 512,
                        height: 512,
                        note: 'png, webp · 최대 5MB',
                      }}
                      disabled={!canEdit}
                    />
                    <div className="sys-form-help">
                      512×512 PNG 또는 WebP, 투명 배경을 권장합니다.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* 4. 적용 대상 */}
          <Card size="small" title="적용 대상" className="event-section-card">
            <div className="sys-form-table">
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <label htmlFor={targetScopeInputId}>인증 대상 제휴처</label>
                </div>
                <div className="sys-form-td">
                  <Radio.Group
                    id={targetScopeInputId}
                    aria-label="인증 대상 제휴처"
                    value={values.targetScope}
                    onChange={(e) =>
                      handleTargetScopeChange(e.target.value as 'all' | 'select')
                    }
                    disabled={!canEdit}
                  >
                    <Radio value="all">전체</Radio>
                    <Radio value="select">지정</Radio>
                  </Radio.Group>
                </div>
              </div>
            </div>

            {values.targetScope === 'select' && (
              <div ref={targetPartnerWrapRef}>
                <TargetPartnerTable
                  partnerIds={values.targetPartnerIds}
                  canEdit={canEdit}
                  error={errors.targetPartnerIds}
                  onOpenSearch={() => setPartnerModalOpen(true)}
                  onRemove={handleRemovePartner}
                />
              </div>
            )}
          </Card>

          {/* 5. 운영 */}
          <Card size="small" title="운영" className="event-section-card">
            <div className="sys-form-table">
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
          </Card>
        </div>
      </Form>

      <FormFooter
        left={
          canEdit && mode === 'edit' && onCopy ? (
            <Button onClick={() => void handleCopy()}>복사해서 등록</Button>
          ) : undefined
        }
      >
        <Button onClick={() => void handleCancel()}>취소</Button>
        {canEdit && <SaveButton state={saveState.state} onClick={handleSave} />}
      </FormFooter>

      <PartnerSearchModal
        open={partnerModalOpen}
        onClose={() => setPartnerModalOpen(false)}
        multiple
        excludeIds={values.targetPartnerIds}
        onSelect={handleAddPartners}
      />
    </PagePanel>
  );
}
