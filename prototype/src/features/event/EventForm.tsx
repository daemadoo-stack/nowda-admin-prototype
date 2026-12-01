import { Button, Card, Form, Radio, type InputRef } from 'antd';
import type { TextAreaRef } from 'antd/es/input/TextArea';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePerm } from '../../app/permission';
import { confirmUnsaved, useUnsavedGuard } from '../../app/unsaved';
import { ByteLimitInput, byteLength, bytesHint } from '../../components/ByteLimitInput';
import { FormFooter } from '../../components/FormFooter';
import { ImageUpload } from '../../components/ImageUpload';
import { LangTabs } from '../../components/LangTabs';
import { PagePanel } from '../../components/PagePanel';
import { RecordIdRow } from '../../components/RecordIdRow';
import { SaveButton, useSaveState } from '../../components/SaveButton';
import { WebEditor } from '../../components/WebEditor';
import { YmdRangeInput, isYmdRangeReversed } from '../../components/YmdRangeInput';
import { YnRadio } from '../../components/YnRadio';
import { useDb } from '../../data/db';
import type { DetailType, LangCd, LinkTarget, VjDgtEvent, YN } from '../../data/types';
import { isEditorEmpty } from '../../lib/html';
import { LANGS, type LangInfo } from '../../lib/langs';
import { isHttpUrl, LINK_FORMAT_MSG, requiredMsg } from '../../lib/messages';

const EXPOSED_LANG_TITLE_MSG = '노출하는 언어는 제목을 입력해야 합니다.';
const CONTENT_REQUIRED_MSG = '본문 게시는 국문 이벤트 내용이 필요합니다.';
const FOREIGN_LANGS: readonly Exclude<LangCd, 'kr'>[] = ['en', 'jp', 'cn', 'zh'];

type LangEntry = {
  registered: boolean;
  title: string;
  content: string;
  useYn: YN;
};

type EventFormValues = {
  langs: Record<LangCd, LangEntry>;
  bannerImage: string | null;
  stday: string | null;
  fnsday: string | null;
  detailType: DetailType;
  linkValue: string;
  linkTarget: LinkTarget;
  useYn: YN;
};

type LangFieldErrors = {
  title?: string;
  content?: string;
};

type EventFormErrors = {
  langs?: Partial<Record<LangCd, LangFieldErrors>>;
  stday?: string;
  fnsday?: string;
  linkValue?: string;
};

type FocusTarget =
  | { type: 'langTitle'; lang: LangCd }
  | { type: 'langContent'; lang: LangCd }
  | { type: 'period' }
  | { type: 'linkValue' };

function normalizeHtmlForCompare(html: string): string {
  return isEditorEmpty(html) ? '' : html;
}

function buildInitialValues(event: VjDgtEvent | null): EventFormValues {
  if (!event) {
    return {
      langs: {
        kr: { registered: true, title: '', content: '', useYn: 'y' },
        en: { registered: false, title: '', content: '', useYn: 'n' },
        jp: { registered: false, title: '', content: '', useYn: 'n' },
        cn: { registered: false, title: '', content: '', useYn: 'n' },
        zh: { registered: false, title: '', content: '', useYn: 'n' },
      },
      bannerImage: null,
      stday: null,
      fnsday: null,
      detailType: 'content',
      linkValue: '',
      linkTarget: 'current',
      useYn: 'y',
    };
  }

  const buildForeign = (
    title: string | null,
    content: string | null,
    useYn: YN
  ): LangEntry => {
    const isRegistered = Boolean(title && title.trim());
    if (!isRegistered) {
      return { registered: false, title: '', content: '', useYn: 'n' };
    }
    return {
      registered: true,
      title: title ?? '',
      content: content ?? '',
      useYn,
    };
  };

  return {
    langs: {
      kr: {
        registered: true,
        title: event.TITLE_KR ?? '',
        content: event.CONTENT_KR ?? '',
        useYn: event.USEYN_KR,
      },
      en: buildForeign(event.TITLE_EN, event.CONTENT_EN, event.USEYN_EN),
      jp: buildForeign(event.TITLE_JP, event.CONTENT_JP, event.USEYN_JP),
      cn: buildForeign(event.TITLE_CN, event.CONTENT_CN, event.USEYN_CN),
      zh: buildForeign(event.TITLE_ZH, event.CONTENT_ZH, event.USEYN_ZH),
    },
    bannerImage: event.BANNER_IMAGE,
    stday: event.STDAY,
    fnsday: event.FNSDAY,
    detailType: event.DETAIL_TYPE,
    linkValue: event.LINK_VALUE ?? '',
    linkTarget: event.LINK_TARGET,
    useYn: event.USEYN,
  };
}

function isSameValues(a: EventFormValues, b: EventFormValues): boolean {
  if (
    a.bannerImage !== b.bannerImage ||
    a.stday !== b.stday ||
    a.fnsday !== b.fnsday ||
    a.detailType !== b.detailType ||
    a.useYn !== b.useYn
  ) {
    return false;
  }

  if (a.detailType === 'external') {
    if (a.linkValue !== b.linkValue || a.linkTarget !== b.linkTarget) {
      return false;
    }
  }

  for (const lang of LANGS) {
    const ea = a.langs[lang.code];
    const eb = b.langs[lang.code];
    if (ea.registered !== eb.registered) return false;
    if (!ea.registered && !eb.registered) continue;
    if (
      ea.title !== eb.title ||
      normalizeHtmlForCompare(ea.content) !== normalizeHtmlForCompare(eb.content) ||
      ea.useYn !== eb.useYn
    ) {
      return false;
    }
  }

  return true;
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

export type EventFormProps = {
  mode: 'create' | 'edit';
  eventId: string | null;
  onBackToList: () => void;
  onCreated: (newEventId: string) => void;
};

/**
 * EVT-02 나우다 이벤트 등록·수정 (기획서 6.3절, main-evt.html EVT-02)
 */
export function EventForm({ mode, eventId, onBackToList, onCreated }: EventFormProps) {
  const perm = usePerm();
  const canEdit = perm.update;

  const events = useDb((s) => s.tables.VJ_DGT_EVENT);
  const targetEvent = useMemo(
    () =>
      mode === 'edit' && eventId
        ? events.find((e) => e.EVENTID === eventId) ?? null
        : null,
    [mode, eventId, events]
  );

  const [values, setValues] = useState<EventFormValues>(() =>
    buildInitialValues(targetEvent)
  );
  const [savedSnapshot, setSavedSnapshot] = useState<EventFormValues>(() =>
    buildInitialValues(targetEvent)
  );
  const [activeLang, setActiveLang] = useState<LangCd>('kr');
  const [errors, setErrors] = useState<EventFormErrors>({});
  const saveState = useSaveState();

  const idBase = useId();
  const stdayInputId = `${idBase}-stday`;
  const fnsdayInputId = `${idBase}-fnsday`;
  const detailTypeInputId = `${idBase}-detailType`;
  const linkInputId = `${idBase}-linkValue`;
  const linkTargetInputId = `${idBase}-linkTarget`;
  const useYnInputId = `${idBase}-useYn`;

  const titleRefs = useRef<Partial<Record<LangCd, InputRef | TextAreaRef | null>>>({});
  const contentWrapRefs = useRef<Partial<Record<LangCd, HTMLDivElement | null>>>({});
  const periodWrapRef = useRef<HTMLDivElement>(null);
  const linkValueRef = useRef<InputRef | TextAreaRef>(null);

  const pendingFocusRef = useRef<FocusTarget | null>(null);
  const [focusTick, setFocusTick] = useState(0);

  useEffect(() => {
    const target = pendingFocusRef.current;
    if (!target) return;
    pendingFocusRef.current = null;

    const rafId = window.requestAnimationFrame(() => {
      if (target.type === 'langTitle') {
        focusAndScrollInput(titleRefs.current[target.lang] ?? null);
      } else if (target.type === 'langContent') {
        const wrap = contentWrapRefs.current[target.lang];
        wrap?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
        wrap?.querySelector<HTMLElement>('.ProseMirror, textarea')?.focus();
      } else if (target.type === 'period') {
        periodWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (target.type === 'linkValue') {
        focusAndScrollInput(linkValueRef.current);
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [focusTick]);

  const isDirty = canEdit && !isSameValues(values, savedSnapshot);
  useUnsavedGuard(isDirty);

  const errorLangs = useMemo<LangCd[]>(
    () =>
      LANGS.map((l) => l.code).filter((code) => {
        const e = errors.langs?.[code];
        return Boolean(e && (e.title || e.content));
      }),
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

  const canRegisterForeign = values.langs.kr.title.trim().length > 0;

  const updateLangField = <K extends 'title' | 'content' | 'useYn'>(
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

      if (field === 'title' && nextLangErr.title) {
        delete nextLangErr.title;
        changed = true;
      }
      if (field === 'content' && nextLangErr.content) {
        delete nextLangErr.content;
        changed = true;
      }
      if (
        field === 'useYn' &&
        langCode !== 'kr' &&
        nextValue === 'n' &&
        nextLangErr.title === EXPOSED_LANG_TITLE_MSG
      ) {
        delete nextLangErr.title;
        changed = true;
      }

      if (!changed) return prev;

      const nextLangs = { ...prev.langs };
      if (!nextLangErr.title && !nextLangErr.content) {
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
          title: prev.langs.kr.title,
          content: prev.langs.kr.content,
          useYn: 'y',
        },
      },
    }));
    saveState.reset();
  };

  const updateField = <K extends Exclude<keyof EventFormValues, 'langs'>>(
    field: K,
    nextValue: EventFormValues[K]
  ) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    if (field === 'linkValue') {
      setErrors((prev) => {
        if (!prev.linkValue) return prev;
        const next = { ...prev };
        delete next.linkValue;
        return next;
      });
    }
    saveState.reset();
  };

  const handleDetailTypeChange = (nextDetailType: DetailType) => {
    setValues((prev) => ({ ...prev, detailType: nextDetailType }));
    setErrors((prev) => {
      let changed = false;
      const next: EventFormErrors = { ...prev };

      if (nextDetailType === 'external' && prev.langs?.kr?.content) {
        const nextKr: LangFieldErrors = { ...prev.langs.kr };
        delete nextKr.content;
        const nextLangs = { ...prev.langs };
        if (!nextKr.title) {
          delete nextLangs.kr;
        } else {
          nextLangs.kr = nextKr;
        }
        next.langs = nextLangs;
        changed = true;
      }

      if (nextDetailType === 'content' && prev.linkValue) {
        delete next.linkValue;
        changed = true;
      }

      return changed ? next : prev;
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

  const handleSave = () => {
    if (!canEdit) return;

    const nextLangErrors: Partial<Record<LangCd, LangFieldErrors>> = {};
    const nextErrors: EventFormErrors = {};

    // 1. 국문 제목 (필수, 500바이트)
    const krTitle = values.langs.kr.title;
    const krTitleTrimmed = krTitle.trim();
    if (!krTitleTrimmed) {
      nextLangErrors.kr = {
        ...nextLangErrors.kr,
        title: requiredMsg('이벤트 제목', 'input'),
      };
    } else if (byteLength(krTitle) > 500) {
      nextLangErrors.kr = {
        ...nextLangErrors.kr,
        title: `최대 500 byte(${bytesHint(500)})까지 입력할 수 있습니다.`,
      };
    }

    // 2. 국문 내용 ('본문 게시'면 필수)
    if (values.detailType === 'content' && isEditorEmpty(values.langs.kr.content)) {
      nextLangErrors.kr = {
        ...nextLangErrors.kr,
        content: CONTENT_REQUIRED_MSG,
      };
    }

    // 3. 등록된 외국어 검증 (노출 Y면 제목 필수 D-14⑤, 500바이트)
    for (const code of FOREIGN_LANGS) {
      const entry = values.langs[code];
      if (!entry.registered) continue;
      const trimmed = entry.title.trim();
      if (entry.useYn === 'y' && !trimmed) {
        nextLangErrors[code] = {
          ...nextLangErrors[code],
          title: EXPOSED_LANG_TITLE_MSG,
        };
      } else if (byteLength(entry.title) > 500) {
        nextLangErrors[code] = {
          ...nextLangErrors[code],
          title: `최대 500 byte(${bytesHint(500)})까지 입력할 수 있습니다.`,
        };
      }
    }

    if (Object.keys(nextLangErrors).length > 0) {
      nextErrors.langs = nextLangErrors;
    }

    // 4. 기간 (필수, 시작일 ≤ 종료일)
    if (!values.stday) {
      nextErrors.stday = requiredMsg('이벤트 시작일', 'input');
    }
    if (!values.fnsday) {
      nextErrors.fnsday = requiredMsg('이벤트 종료일', 'input');
    }
    const periodReversed = isYmdRangeReversed(values.stday, values.fnsday);

    // 5. 외부 URL 링크 값 (필수, http(s)://, 500바이트)
    const trimmedLink = values.linkValue.trim();
    if (values.detailType === 'external') {
      if (!trimmedLink) {
        nextErrors.linkValue = requiredMsg('링크 값', 'input');
      } else if (!isHttpUrl(trimmedLink)) {
        nextErrors.linkValue = LINK_FORMAT_MSG;
      } else if (byteLength(values.linkValue) > 500) {
        nextErrors.linkValue = `최대 500 byte(${bytesHint(500)})까지 입력할 수 있습니다.`;
      }
    }

    const hasErrors =
      Object.keys(nextLangErrors).length > 0 ||
      Boolean(nextErrors.stday) ||
      Boolean(nextErrors.fnsday) ||
      periodReversed ||
      Boolean(nextErrors.linkValue);

    if (hasErrors) {
      setErrors(nextErrors);
      saveState.setInvalid();

      // 첫 오류로 이동 (다국어 탭에 있으면 오류 있는 첫 탭으로 전환 — R-07, D-15⑥)
      const firstErrLang = LANGS.map((l) => l.code).find((code) => {
        const e = nextLangErrors[code];
        return Boolean(e && (e.title || e.content));
      });

      if (firstErrLang) {
        setActiveLang(firstErrLang);
        const langErr = nextLangErrors[firstErrLang];
        pendingFocusRef.current = langErr?.title
          ? { type: 'langTitle', lang: firstErrLang }
          : { type: 'langContent', lang: firstErrLang };
      } else if (nextErrors.stday || nextErrors.fnsday || periodReversed) {
        pendingFocusRef.current = { type: 'period' };
      } else if (nextErrors.linkValue) {
        pendingFocusRef.current = { type: 'linkValue' };
      }
      setFocusTick((t) => t + 1);
      return;
    }

    // 저장용 다국어 값 정규화: 미등록 언어 및 제목 없이 노출 N으로 저장한 외국어는 null / 'n'
    const krContentSaved = isEditorEmpty(values.langs.kr.content)
      ? null
      : values.langs.kr.content;

    const normalizeForeign = (code: Exclude<LangCd, 'kr'>) => {
      const entry = values.langs[code];
      const trimmedTitle = entry.title.trim();
      if (!entry.registered || !trimmedTitle) {
        return {
          title: null as string | null,
          content: null as string | null,
          useYn: 'n' as YN,
          formEntry: {
            registered: false,
            title: '',
            content: '',
            useYn: 'n' as YN,
          },
        };
      }
      const savedContent = isEditorEmpty(entry.content) ? null : entry.content;
      return {
        title: trimmedTitle,
        content: savedContent,
        useYn: entry.useYn,
        formEntry: {
          registered: true,
          title: trimmedTitle,
          content: savedContent ?? '',
          useYn: entry.useYn,
        },
      };
    };

    const enSaved = normalizeForeign('en');
    const jpSaved = normalizeForeign('jp');
    const cnSaved = normalizeForeign('cn');
    const zhSaved = normalizeForeign('zh');

    const savedLinkValue = values.detailType === 'external' ? trimmedLink : null;
    const savedLinkTarget: LinkTarget =
      values.detailType === 'external' ? values.linkTarget : 'current';

    const payload = {
      TITLE_KR: krTitleTrimmed,
      TITLE_EN: enSaved.title,
      TITLE_JP: jpSaved.title,
      TITLE_CN: cnSaved.title,
      TITLE_ZH: zhSaved.title,
      CONTENT_KR: krContentSaved,
      CONTENT_EN: enSaved.content,
      CONTENT_JP: jpSaved.content,
      CONTENT_CN: cnSaved.content,
      CONTENT_ZH: zhSaved.content,
      USEYN_KR: values.langs.kr.useYn,
      USEYN_EN: enSaved.useYn,
      USEYN_JP: jpSaved.useYn,
      USEYN_CN: cnSaved.useYn,
      USEYN_ZH: zhSaved.useYn,
      BANNER_IMAGE: values.bannerImage,
      STDAY: values.stday!,
      FNSDAY: values.fnsday!,
      DETAIL_TYPE: values.detailType,
      LINK_VALUE: savedLinkValue,
      LINK_TARGET: savedLinkTarget,
      USEYN: values.useYn,
    };

    const nextSavedValues: EventFormValues = {
      langs: {
        kr: {
          registered: true,
          title: krTitleTrimmed,
          content: krContentSaved ?? '',
          useYn: values.langs.kr.useYn,
        },
        en: enSaved.formEntry,
        jp: jpSaved.formEntry,
        cn: cnSaved.formEntry,
        zh: zhSaved.formEntry,
      },
      bannerImage: values.bannerImage,
      stday: values.stday,
      fnsday: values.fnsday,
      detailType: values.detailType,
      linkValue: savedLinkValue ?? '',
      linkTarget: savedLinkTarget,
      useYn: values.useYn,
    };

    const db = useDb.getState();

    if (mode === 'create') {
      const newId = db.nextId('EVT', 6);
      const maxSort = db.tables.VJ_DGT_EVENT.reduce(
        (max, row) => Math.max(max, row.SORT_ORDER),
        0
      );

      db.insert('VJ_DGT_EVENT', {
        EVENTID: newId,
        ...payload,
        SORT_ORDER: maxSort + 1,
      });

      setErrors({});
      setValues(nextSavedValues);
      setSavedSnapshot(nextSavedValues);
      saveState.setSaved();
      onCreated(newId);
    } else if (eventId) {
      db.update('VJ_DGT_EVENT', eventId, payload);

      setErrors({});
      setValues(nextSavedValues);
      setSavedSnapshot(nextSavedValues);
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

  const panelTitle = mode === 'create' ? '나우다 이벤트 등록' : '나우다 이벤트 수정';

  return (
    <PagePanel title={panelTitle}>
      <RecordIdRow label="ID" value={mode === 'edit' ? eventId : null} />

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
                const titleInputId = `${idBase}-title-${lang.code}`;
                const langUseYnId = `${idBase}-useYn-${lang.code}`;

                return (
                  <div className="sys-form-table">
                    {/* 이벤트 제목 */}
                    <div className="sys-form-row">
                      <div
                        className={`sys-form-th${lang.code === 'kr' ? ' is-required' : ''}`}
                      >
                        <label htmlFor={titleInputId}>이벤트 제목</label>
                      </div>
                      <div className="sys-form-td">
                        <div className="sys-form-field">
                          <ByteLimitInput
                            ref={(el) => {
                              titleRefs.current[lang.code] = el;
                            }}
                            id={titleInputId}
                            value={entry.title}
                            onChange={(v) => updateLangField(lang.code, 'title', v)}
                            maxBytes={500}
                            status={langErr?.title ? 'error' : undefined}
                            disabled={!canEdit}
                          />
                          {langErr?.title && (
                            <div className="sys-form-error" role="alert">
                              {langErr.title}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 이벤트 내용 */}
                    <div className="sys-form-row">
                      <div className="sys-form-th">
                        <span>이벤트 내용</span>
                      </div>
                      <div
                        className="sys-form-td"
                        ref={(el) => {
                          contentWrapRefs.current[lang.code] = el;
                        }}
                      >
                        <div className="sys-form-field">
                          <WebEditor
                            value={entry.content}
                            onChange={(html) => updateLangField(lang.code, 'content', html)}
                            minHeight={200}
                            disabled={!canEdit}
                            status={langErr?.content ? 'error' : undefined}
                          />
                          {langErr?.content && (
                            <div className="sys-form-error" role="alert">
                              {langErr.content}
                            </div>
                          )}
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
                          onChange={(v) => updateLangField(lang.code, 'useYn', v)}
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
              {/* 대표(배너) 이미지 */}
              <div className="sys-form-row">
                <div className="sys-form-th">
                  <span>대표(배너) 이미지</span>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field">
                    <ImageUpload
                      value={values.bannerImage}
                      onChange={(v) => updateField('bannerImage', v)}
                      accept={['jpg', 'png']}
                      maxSizeMB={5}
                      recommend={{ width: 1925, height: 500, note: '가로형' }}
                      disabled={!canEdit}
                    />
                  </div>
                </div>
              </div>

              {/* 이벤트 시작일 / 종료일 */}
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <label htmlFor={stdayInputId}>이벤트 시작일 / 종료일</label>
                </div>
                <div className="sys-form-td" ref={periodWrapRef}>
                  <div className="sys-form-field">
                    <YmdRangeInput
                      start={values.stday}
                      end={values.fnsday}
                      onChange={updatePeriod}
                      disabled={!canEdit}
                      startLabel="이벤트 시작일"
                      endLabel="이벤트 종료일"
                      startId={stdayInputId}
                      endId={fnsdayInputId}
                      startError={errors.stday}
                      endError={errors.fnsday}
                    />
                    <div className="sys-form-help">
                      목록의 진행상태(예정·진행중·종료) 계산 기준입니다.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* 3. 상세 진입 / 링크 */}
          <Card size="small" title="상세 진입 / 링크" className="event-section-card">
            <div className="sys-form-table">
              {/* 상세 진입 방식 */}
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <label htmlFor={detailTypeInputId}>상세 진입 방식</label>
                </div>
                <div className="sys-form-td">
                  <Radio.Group
                    id={detailTypeInputId}
                    aria-label="상세 진입 방식"
                    value={values.detailType}
                    onChange={(e) =>
                      handleDetailTypeChange(e.target.value as DetailType)
                    }
                    disabled={!canEdit}
                  >
                    <Radio value="content">본문 게시</Radio>
                    <Radio value="external">외부 URL</Radio>
                  </Radio.Group>
                </div>
              </div>

              {/* 외부 URL일 때만 표시: 링크 값 · 열기 방식 */}
              {values.detailType === 'external' && (
                <>
                  <div className="sys-form-row">
                    <div className="sys-form-th is-required">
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

                  <div className="sys-form-row">
                    <div className="sys-form-th is-required">
                      <label htmlFor={linkTargetInputId}>열기 방식</label>
                    </div>
                    <div className="sys-form-td">
                      <Radio.Group
                        id={linkTargetInputId}
                        aria-label="열기 방식"
                        value={values.linkTarget}
                        onChange={(e) =>
                          updateField('linkTarget', e.target.value as LinkTarget)
                        }
                        disabled={!canEdit}
                      >
                        <Radio value="current">현재 탭</Radio>
                        <Radio value="new">새 탭</Radio>
                      </Radio.Group>
                    </div>
                  </div>
                </>
              )}
            </div>
          </Card>

          {/* 4. 노출 / 사용 */}
          <Card size="small" title="노출 / 사용" className="event-section-card">
            <div className="sys-form-table">
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <label htmlFor={useYnInputId}>사용여부(전체)</label>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-inline">
                    <YnRadio
                      id={useYnInputId}
                      aria-label="사용여부(전체)"
                      value={values.useYn}
                      onChange={(v) => updateField('useYn', v)}
                      disabled={!canEdit}
                    />
                    <span className="sys-form-help">게시글 노출 여부</span>
                  </div>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </Form>

      <FormFooter>
        <Button onClick={() => void handleCancel()}>취소</Button>
        {canEdit && <SaveButton state={saveState.state} onClick={handleSave} />}
      </FormFooter>
    </PagePanel>
  );
}
