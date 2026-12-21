import { Alert, Button, Checkbox, Input, type InputRef } from 'antd';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePerm } from '../../app/permission';
import {
  confirmUnsaved,
  getMessageApi,
  getModalApi,
  useUnsavedGuard,
} from '../../app/unsaved';
import { FormFooter } from '../../components/FormFooter';
import { PagePanel } from '../../components/PagePanel';
import { SaveButton, useSaveState } from '../../components/SaveButton';
import { useDb } from '../../data/db';
import type { BlockType, PageData, PageSection } from '../../data/pageSchema';
import {
  adminName,
  pageCurrentRevision,
  pagePublishState,
} from '../../data/selectors';
import type { LangCd, NwdPage } from '../../data/types';
import { fmtDateTime, nowStr } from '../../lib/format';
import { LANGS } from '../../lib/langs';
import { dupMsg, requiredMsg } from '../../lib/messages';
import { AddSectionModal } from './AddSectionModal';
import {
  createDefaultSection,
  makeErrorDomKey,
  mergeTranslatedSection,
  nextItemId,
  normalizeSectionForSave,
  sectionHasKrText,
  translateAllSections,
  translateSection,
  validateSectionForSave,
  validateSectionsForSave,
  type SectionFieldError,
} from './blocks/defs';
import { HistoryModal } from './HistoryModal';
import { PagePublishStateTag } from './PageList';
import { PreviewModal } from './PreviewModal';
import {
  formatPublishErrorLine,
  isSamePageData,
  nextPageRevNo,
  NO_PUBLISH_DIFF_MSG,
  publishPageRevision,
  validatePublish,
  type PublishFieldError,
} from './publish';
import { PublishModal } from './PublishModal';
import { SectionEditor } from './SectionEditor';
import { SectionList } from './SectionList';

const PAGE_ID_REGEX = /^[a-z][a-z0-9-]{1,39}$/;
const PAGE_ID_FORMAT_MSG =
  '페이지 ID는 영문 소문자로 시작하는 영문 소문자·숫자·하이픈 2~40자로 입력하세요.';
const PAGE_DELETE_CONFIRM_MSG =
  '페이지를 삭제할까요? 사용자 페이지에 더 이상 보이지 않습니다. 작성 중 내용과 게시 이력은 지우지 않아 [복구]할 수 있습니다.';
const SECTION_DELETE_CONFIRM_MSG =
  '섹션을 삭제할까요? 저장하면 작성 중 내용에서 빠지고, 이미 게시한 내용은 게시 이력에 남습니다.';

type DraftSnapshot = {
  pageId: string;
  pageName: string;
  description: string;
  langs: LangCd[];
  sections: PageSection[];
};

function cloneSections(sections: readonly PageSection[]): PageSection[] {
  const cloned = JSON.parse(JSON.stringify(sections)) as PageSection[];
  // 표: 각 행의 칸 수를 열 머리 수에 맞춰 둔다(T29)
  return cloned.map(normalizeSectionForSave);
}

function normalizeLangs(langs: readonly LangCd[]): LangCd[] {
  const set = new Set<LangCd>(langs);
  set.add('kr');
  return LANGS.filter((l) => set.has(l.code)).map((l) => l.code);
}

function buildDraftFromPage(page: NwdPage | null): DraftSnapshot {
  if (!page) {
    return {
      pageId: '',
      pageName: '',
      description: '',
      langs: ['kr'],
      sections: [],
    };
  }
  return {
    pageId: page.PAGEID,
    pageName: page.PAGE_NAME,
    description: page.DESCRIPTION ?? '',
    langs: normalizeLangs(page.DRAFT_DATA.langs),
    sections: cloneSections(page.DRAFT_DATA.sections),
  };
}

export type PageEditorProps = {
  mode: 'create' | 'edit';
  pageId: string | null;
  onBackToList: () => void;
  onCreated: (newPageId: string) => void;
};

/**
 * PGE-02 페이지 등록 · 편집 (기획서 6.19절 · 7.8절 · pge.html PGE-02 · T18 · T20)
 */
export function PageEditor({
  mode,
  pageId: targetPageId,
  onBackToList,
  onCreated,
}: PageEditorProps) {
  const perm = usePerm();
  const tables = useDb((s) => s.tables);
  const insert = useDb((s) => s.insert);
  const update = useDb((s) => s.update);

  const targetPage = useMemo(() => {
    if (mode !== 'edit' || !targetPageId) return null;
    return tables.NWD_PAGE.find((p) => p.PAGEID === targetPageId) ?? null;
  }, [mode, targetPageId, tables.NWD_PAGE]);

  const initialDraft = useMemo(
    () => buildDraftFromPage(mode === 'edit' ? targetPage : null),
    // 초기 마운트 시점 1회만 계산하고, 이후 페이지 전환은 effect에서 처리
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [draftPageId, setDraftPageId] = useState<string>(initialDraft.pageId);
  const [pageName, setPageName] = useState<string>(initialDraft.pageName);
  const [description, setDescription] = useState<string>(initialDraft.description);
  const [langs, setLangs] = useState<LangCd[]>(initialDraft.langs);
  const [sections, setSections] = useState<PageSection[]>(initialDraft.sections);
  const [savedSnapshotJson, setSavedSnapshotJson] = useState<string>(() =>
    JSON.stringify(initialDraft)
  );

  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(
    initialDraft.sections[0]?.id ?? null
  );
  const [activeLang, setActiveLang] = useState<LangCd>('kr');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [publishModalOpen, setPublishModalOpen] = useState(false);

  const [pageIdError, setPageIdError] = useState<string | null>(null);
  const [pageNameError, setPageNameError] = useState<string | null>(null);
  const [sectionErrors, setSectionErrors] = useState<SectionFieldError[]>([]);
  const [publishGlobalError, setPublishGlobalError] = useState<string | null>(null);
  const [publishErrors, setPublishErrors] = useState<PublishFieldError[]>([]);

  const [forceExpand, setForceExpand] = useState<{
    itemId: string;
    nonce: number;
  } | null>(null);
  const [errorFocusRequest, setErrorFocusRequest] = useState<{
    domKey: string;
    nonce: number;
  } | null>(null);
  const [translatedFlags, setTranslatedFlags] = useState<Record<string, boolean>>(
    {}
  );

  const saveState = useSaveState();
  const {
    state: saveBtnState,
    setInvalid: setSaveInvalid,
    setSaved: setSaveSaved,
    reset: resetSaveState,
  } = saveState;

  const pageIdInputId = useId();
  const pageNameInputId = useId();
  const descInputId = useId();

  const pageIdRef = useRef<InputRef>(null);
  const pageNameRef = useRef<InputRef>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadKey = mode === 'edit' ? `edit:${targetPageId ?? ''}` : 'create';
  const loadedKeyRef = useRef<string>(loadKey);
  const draftEpochRef = useRef<number>(0);
  const focusNonceRef = useRef<number>(0);
  const sectionsRef = useRef<PageSection[]>(sections);
  sectionsRef.current = sections;
  const langsRef = useRef<LangCd[]>(langs);
  langsRef.current = langs;

  useEffect(() => {
    return () => {
      draftEpochRef.current += 1;
    };
  }, []);

  const applyDraftFromPage = useCallback(
    (page: NwdPage | null) => {
      const next = buildDraftFromPage(page);
      draftEpochRef.current += 1;
      sectionsRef.current = next.sections;
      langsRef.current = next.langs;
      setDraftPageId(next.pageId);
      setPageName(next.pageName);
      setDescription(next.description);
      setLangs(next.langs);
      setSections(next.sections);
      setSavedSnapshotJson(JSON.stringify(next));
      setSelectedSectionId(next.sections[0]?.id ?? null);
      setActiveLang('kr');
      setPageIdError(null);
      setPageNameError(null);
      setSectionErrors([]);
      setPublishGlobalError(null);
      setPublishErrors([]);
      setForceExpand(null);
      setErrorFocusRequest(null);
      setTranslatedFlags({});
      resetSaveState();
    },
    [resetSaveState]
  );

  // 다른 페이지로 전환된 경우에만 폼 상태 재초기화 (신규 저장 직후 create → edit 전환은 유지)
  useEffect(() => {
    if (loadedKeyRef.current === loadKey) return;
    loadedKeyRef.current = loadKey;
    applyDraftFromPage(mode === 'edit' ? targetPage : null);
  }, [loadKey, mode, targetPage, applyDraftFromPage]);

  const isDeleted = mode === 'edit' && targetPage?.USEYN === 'n';
  const canEdit = perm.update && !isDeleted;

  const currentSnapshotJson = useMemo(
    () =>
      JSON.stringify({
        pageId: draftPageId,
        pageName,
        description,
        langs,
        sections,
      } satisfies DraftSnapshot),
    [draftPageId, pageName, description, langs, sections]
  );

  const dirty = canEdit && currentSnapshotJson !== savedSnapshotJson;
  useUnsavedGuard(dirty);

  const currentPageData = useMemo<PageData>(
    () => ({
      schemaVersion: 1,
      langs: normalizeLangs(langs),
      sections,
    }),
    [langs, sections]
  );

  // 검증 실패 후 해당 섹션 오류 입력란으로 스크롤·포커스 (접힌 카드 펼침과 탭 전환 반영 뒤 실행)
  useEffect(() => {
    if (!errorFocusRequest) return;
    const { domKey } = errorFocusRequest;
    let innerFrameId = 0;
    const outerFrameId = window.requestAnimationFrame(() => {
      innerFrameId = window.requestAnimationFrame(() => {
        const root = containerRef.current;
        if (!root) return;
        const findMatch = (attr: string): HTMLElement | null => {
          const candidates = root.querySelectorAll<HTMLElement>(`[${attr}]`);
          let visibleMatch: HTMLElement | null = null;
          let fallbackMatch: HTMLElement | null = null;
          for (const el of candidates) {
            if (el.getAttribute(attr) !== domKey) continue;
            if (!fallbackMatch) fallbackMatch = el;
            if (el.offsetParent !== null) {
              visibleMatch = el;
              break;
            }
          }
          return visibleMatch ?? fallbackMatch;
        };

        let targetEl = findMatch('data-error-key');
        let focusIndex = 0;
        if (!targetEl) {
          targetEl = findMatch('data-error-start-key');
          focusIndex = 0;
        }
        if (!targetEl) {
          targetEl = findMatch('data-error-end-key');
          focusIndex = 1;
        }
        if (!targetEl) return;
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const focusables = targetEl.querySelectorAll<HTMLElement>(
          'input:not([disabled]):not([type="file"]):not([type="hidden"]), textarea:not([disabled]), button:not([disabled]), [role="button"][tabindex="0"]'
        );
        const focusTarget = focusables[focusIndex] ?? focusables[0];
        focusTarget?.focus({ preventScroll: true });
      });
    });
    return () => {
      window.cancelAnimationFrame(outerFrameId);
      if (innerFrameId) window.cancelAnimationFrame(innerFrameId);
    };
  }, [errorFocusRequest]);

  // 수정 권한이 사라지면 편집용 팝업 닫기
  useEffect(() => {
    if (!canEdit) {
      if (addModalOpen) setAddModalOpen(false);
      if (publishModalOpen) setPublishModalOpen(false);
    }
  }, [canEdit, addModalOpen, publishModalOpen]);

  const resetInvalidState = useCallback(() => {
    if (saveBtnState === 'invalid') {
      resetSaveState();
    }
  }, [saveBtnState, resetSaveState]);

  const canEditRef = useRef<boolean>(canEdit);
  canEditRef.current = canEdit;
  const publishErrorActiveRef = useRef<boolean>(false);
  publishErrorActiveRef.current =
    publishErrors.length > 0 || Boolean(publishGlobalError);
  const resetInvalidStateRef = useRef<() => void>(resetInvalidState);
  resetInvalidStateRef.current = resetInvalidState;

  /** 게시 검증 오류가 떠 있는 상태에서 입력·언어·숨김을 바꾸면 오류 상태를 즉시 재계산 (R-07) */
  const refreshPublishErrorsIfActive = useCallback(
    (nextLangs: LangCd[], nextSections: PageSection[]) => {
      if (publishErrors.length === 0 && !publishGlobalError) return;
      const recheck = validatePublish({
        schemaVersion: 1,
        langs: normalizeLangs(nextLangs),
        sections: nextSections,
      });
      setPublishGlobalError(recheck.globalError);
      setPublishErrors(recheck.errors);
    },
    [publishErrors.length, publishGlobalError]
  );

  const navigateToSectionError = useCallback((err: SectionFieldError) => {
    focusNonceRef.current += 1;
    const nonce = focusNonceRef.current;
    setSelectedSectionId(err.sectionId);
    if (err.lang) {
      setActiveLang(err.lang);
    }
    if (err.itemId) {
      setForceExpand({ itemId: err.itemId, nonce });
    }
    setErrorFocusRequest({
      domKey: makeErrorDomKey(err.sectionId, err.fieldKey, err.lang),
      nonce,
    });
  }, []);

  const allSectionErrors = useMemo<SectionFieldError[]>(() => {
    if (publishErrors.length === 0) return sectionErrors;
    if (sectionErrors.length === 0) return publishErrors;
    const seen = new Set(
      sectionErrors.map((e) => makeErrorDomKey(e.sectionId, e.fieldKey, e.lang))
    );
    const merged: SectionFieldError[] = [...sectionErrors];
    for (const pe of publishErrors) {
      const k = makeErrorDomKey(pe.sectionId, pe.fieldKey, pe.lang);
      if (!seen.has(k)) {
        seen.add(k);
        merged.push(pe);
      }
    }
    return merged;
  }, [sectionErrors, publishErrors]);

  const selectedSectionIndex = useMemo(
    () => sections.findIndex((s) => s.id === selectedSectionId),
    [sections, selectedSectionId]
  );

  const selectedSection =
    selectedSectionIndex >= 0 ? sections[selectedSectionIndex] : null;

  const errorSectionIds = useMemo(
    () => new Set(allSectionErrors.map((e) => e.sectionId)),
    [allSectionErrors]
  );

  const selectedSectionErrors = useMemo(
    () =>
      selectedSection
        ? allSectionErrors.filter((e) => e.sectionId === selectedSection.id)
        : [],
    [allSectionErrors, selectedSection]
  );

  const currentRevision = useMemo(
    () =>
      targetPage
        ? pageCurrentRevision(targetPage, tables.NWD_PAGE_REVISION)
        : null,
    [targetPage, tables.NWD_PAGE_REVISION]
  );

  const publishState = useMemo(
    () =>
      targetPage
        ? pagePublishState(targetPage, tables.NWD_PAGE_REVISION)
        : 'unpublished',
    [targetPage, tables.NWD_PAGE_REVISION]
  );

  const nextRevNo = useMemo(() => {
    const pid = mode === 'edit' ? targetPage?.PAGEID : draftPageId.trim();
    if (!pid) return 1;
    return nextPageRevNo(tables.NWD_PAGE_REVISION, pid);
  }, [mode, targetPage, draftPageId, tables.NWD_PAGE_REVISION]);

  const handleToggleLang = (code: LangCd, checked: boolean) => {
    if (!canEdit || code === 'kr') return;
    resetInvalidState();
    const nextLangs = normalizeLangs(
      checked ? [...langs, code] : langs.filter((item) => item !== code)
    );
    setLangs(nextLangs);
    refreshPublishErrorsIfActive(nextLangs, sections);
  };

  const handleAddSection = (type: BlockType) => {
    if (!canEdit) return;
    resetInvalidState();
    const reservedIds = new Set<string>();
    if (mode === 'edit' && targetPage) {
      for (const rev of tables.NWD_PAGE_REVISION) {
        if (rev.PAGEID !== targetPage.PAGEID) continue;
        for (const sec of rev.DATA.sections) {
          reservedIds.add(sec.id);
        }
      }
    }
    const newSec = createDefaultSection(type, sections, reservedIds);
    const idx = sections.findIndex((s) => s.id === selectedSectionId);
    const nextSections =
      idx >= 0
        ? [...sections.slice(0, idx + 1), newSec, ...sections.slice(idx + 1)]
        : [...sections, newSec];
    setSections(nextSections);
    setSelectedSectionId(newSec.id);
    setAddModalOpen(false);
    refreshPublishErrorsIfActive(langs, nextSections);
  };

  const handleReorderSections = (nextSections: PageSection[]) => {
    if (!canEdit) return;
    resetInvalidState();
    setSections(nextSections);
    refreshPublishErrorsIfActive(langs, nextSections);
  };

  const handleToggleHidden = (sectionId: string) => {
    if (!canEdit) return;
    resetInvalidState();
    const nextSections = sections.map((sec) =>
      sec.id === sectionId ? { ...sec, hidden: !sec.hidden } : sec
    );
    setSections(nextSections);
    refreshPublishErrorsIfActive(langs, nextSections);
  };

  const handleDeleteSection = (sectionId: string) => {
    if (!canEdit) return;
    getModalApi().confirm({
      title: null,
      icon: null,
      content: SECTION_DELETE_CONFIRM_MSG,
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: () => {
        if (!canEditRef.current) return;
        resetInvalidStateRef.current();
        const latestSections = sectionsRef.current;
        const idx = latestSections.findIndex((s) => s.id === sectionId);
        const nextSections = latestSections.filter((s) => s.id !== sectionId);
        sectionsRef.current = nextSections;
        setSections(nextSections);
        setSectionErrors((prev) => prev.filter((e) => e.sectionId !== sectionId));
        if (publishErrorActiveRef.current) {
          const recheck = validatePublish({
            schemaVersion: 1,
            langs: normalizeLangs(langsRef.current),
            sections: nextSections,
          });
          setPublishGlobalError(recheck.globalError);
          setPublishErrors(recheck.errors);
        }
        setSelectedSectionId((prevSelected) => {
          if (prevSelected !== sectionId) return prevSelected;
          if (idx > 0 && nextSections[idx - 1]) {
            return nextSections[idx - 1].id;
          }
          if (nextSections.length > 0) {
            return nextSections[0].id;
          }
          return null;
        });
      },
    });
  };

  const handleUpdateSection = (nextSection: PageSection) => {
    if (!canEdit) return;
    resetInvalidState();
    const nextSections = sections.map((sec) =>
      sec.id === nextSection.id ? nextSection : sec
    );
    setSections(nextSections);
    // 오류가 표시된 상태면 수정 즉시 해당 섹션 오류를 다시 계산해 해결된 빨간 점 제거 (R-07)
    setSectionErrors((prev) => {
      if (!prev.some((e) => e.sectionId === nextSection.id)) return prev;
      const others = prev.filter((e) => e.sectionId !== nextSection.id);
      const updated = validateSectionForSave(nextSection);
      return [...others, ...updated];
    });
    refreshPublishErrorsIfActive(langs, nextSections);
  };

  const applyTranslatedSections = useCallback(
    (
      translatedList: readonly PageSection[],
      lang: LangCd,
      isAllSections: boolean
    ) => {
      const translatedById = new Map<string, PageSection>(
        translatedList.map((sec) => [sec.id, sec])
      );
      const nextSections = sectionsRef.current.map((sec) => {
        const tr = translatedById.get(sec.id);
        return tr ? mergeTranslatedSection(sec, tr, lang) : sec;
      });
      sectionsRef.current = nextSections;
      setSections((prev) =>
        prev.map((sec) => {
          const tr = translatedById.get(sec.id);
          return tr ? mergeTranslatedSection(sec, tr, lang) : sec;
        })
      );
      resetInvalidStateRef.current();
      setTranslatedFlags((prev) => {
        const next = { ...prev };
        for (const sec of nextSections) {
          const tr = translatedById.get(sec.id);
          if (tr && tr.type === sec.type && sectionHasKrText(tr)) {
            next[`${sec.id}:${lang}`] = true;
          }
        }
        return next;
      });
      setSectionErrors((prev) => {
        if (prev.length === 0) return prev;
        if (isAllSections) {
          return validateSectionsForSave(nextSections);
        }
        if (!prev.some((e) => translatedById.has(e.sectionId))) return prev;
        const others = prev.filter((e) => !translatedById.has(e.sectionId));
        const revalidated = nextSections
          .filter((sec) => translatedById.has(sec.id))
          .flatMap((sec) => validateSectionForSave(sec));
        return [...others, ...revalidated];
      });
      if (publishErrorActiveRef.current) {
        const recheck = validatePublish({
          schemaVersion: 1,
          langs: normalizeLangs(langsRef.current),
          sections: nextSections,
        });
        setPublishGlobalError(recheck.globalError);
        setPublishErrors(recheck.errors);
      }
    },
    []
  );

  const applyTranslatedSection = useCallback(
    (sectionId: string, translated: PageSection, lang: LangCd) => {
      if (translated.id !== sectionId) return;
      applyTranslatedSections([translated], lang, false);
    },
    [applyTranslatedSections]
  );

  const handleTranslateSection = useCallback(
    async (sectionId: string, lang: LangCd): Promise<void> => {
      if (!canEditRef.current) return;
      const startEpoch = draftEpochRef.current;
      const target = sectionsRef.current.find((sec) => sec.id === sectionId);
      if (!target) return;
      const translated = await translateSection(target, lang);
      if (!canEditRef.current || draftEpochRef.current !== startEpoch) return;
      applyTranslatedSection(sectionId, translated, lang);
    },
    [applyTranslatedSection]
  );

  const handleTranslateAllSections = useCallback(
    async (lang: LangCd): Promise<void> => {
      if (!canEditRef.current) return;
      const startEpoch = draftEpochRef.current;
      const snapshot = sectionsRef.current;
      const translated = await translateAllSections(snapshot, lang);
      if (!canEditRef.current || draftEpochRef.current !== startEpoch) return;
      applyTranslatedSections(translated, lang, true);
    },
    [applyTranslatedSections]
  );

  const allocItemId = useCallback(() => nextItemId(sections), [sections]);

  /** T18 저장 검증 (페이지 정보 + 바이트 초과·링크 형식·숫자 범위) */
  const runSaveValidation = useCallback((): {
    ok: boolean;
    trimmedId: string;
    trimmedName: string;
    trimmedDesc: string;
  } => {
    const trimmedId = draftPageId.trim();
    const trimmedName = pageName.trim();
    const trimmedDesc = description.trim();

    let nextIdErr: string | null = null;
    if (mode === 'create') {
      if (!trimmedId) {
        nextIdErr = requiredMsg('페이지 ID', 'input');
      } else if (!PAGE_ID_REGEX.test(trimmedId)) {
        nextIdErr = PAGE_ID_FORMAT_MSG;
      } else if (tables.NWD_PAGE.some((p) => p.PAGEID === trimmedId)) {
        nextIdErr = dupMsg('페이지 ID');
      }
    }

    let nextNameErr: string | null = null;
    if (!trimmedName) {
      nextNameErr = requiredMsg('페이지명', 'input');
    }

    const nextSecErrors = validateSectionsForSave(sections);

    setPageIdError(nextIdErr);
    setPageNameError(nextNameErr);
    setSectionErrors(nextSecErrors);

    if (nextIdErr || nextNameErr || nextSecErrors.length > 0) {
      setSaveInvalid();

      if (nextIdErr) {
        pageIdRef.current?.input?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
        pageIdRef.current?.focus();
      } else if (nextNameErr) {
        pageNameRef.current?.input?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
        pageNameRef.current?.focus();
      } else if (nextSecErrors[0]) {
        navigateToSectionError(nextSecErrors[0]);
      }
      return { ok: false, trimmedId, trimmedName, trimmedDesc };
    }

    return { ok: true, trimmedId, trimmedName, trimmedDesc };
  }, [
    draftPageId,
    pageName,
    description,
    mode,
    tables.NWD_PAGE,
    sections,
    setSaveInvalid,
    navigateToSectionError,
  ]);

  const handleSave = () => {
    if (!canEdit) return;
    setPublishGlobalError(null);
    setPublishErrors([]);

    const check = runSaveValidation();
    if (!check.ok) return;

    const normalizedLangs = normalizeLangs(langs);
    const clonedSections = cloneSections(sections);
    const draftData: PageData = {
      schemaVersion: 1,
      langs: normalizedLangs,
      sections: clonedSections,
    };
    const now = nowStr();

    const nextSnapshot: DraftSnapshot = {
      pageId: mode === 'create' ? check.trimmedId : targetPage!.PAGEID,
      pageName: check.trimmedName,
      description: check.trimmedDesc,
      langs: normalizedLangs,
      sections: clonedSections,
    };

    if (mode === 'create') {
      insert('NWD_PAGE', {
        PAGEID: check.trimmedId,
        PAGE_NAME: check.trimmedName,
        DESCRIPTION: check.trimmedDesc || null,
        DRAFT_DATA: draftData,
        DRAFT_CHANGED: now,
        PUBLISHED_REV: null,
        USEYN: 'y',
      });
      loadedKeyRef.current = `edit:${check.trimmedId}`;
      setDraftPageId(check.trimmedId);
      setPageName(check.trimmedName);
      setDescription(check.trimmedDesc);
      setLangs(normalizedLangs);
      setSections(clonedSections);
      setSavedSnapshotJson(JSON.stringify(nextSnapshot));
      setSaveSaved();
      onCreated(check.trimmedId);
    } else if (targetPage) {
      update('NWD_PAGE', targetPage.PAGEID, {
        PAGE_NAME: check.trimmedName,
        DESCRIPTION: check.trimmedDesc || null,
        DRAFT_DATA: draftData,
        DRAFT_CHANGED: now,
      });
      setPageName(check.trimmedName);
      setDescription(check.trimmedDesc);
      setLangs(normalizedLangs);
      setSections(clonedSections);
      setSavedSnapshotJson(JSON.stringify(nextSnapshot));
      setSaveSaved();
    }
  };

  /** PGE-02 [게시] → 저장 검증 + 게시 검증 + 변경 비교 → PGE-02-P04 */
  const handlePublishClick = () => {
    if (!canEdit) return;

    const saveCheck = runSaveValidation();
    if (!saveCheck.ok) {
      setPublishGlobalError(null);
      setPublishErrors([]);
      return;
    }

    const pubCheck = validatePublish(currentPageData);
    if (!pubCheck.ok) {
      setPublishGlobalError(pubCheck.globalError);
      setPublishErrors(pubCheck.errors);
      if (pubCheck.errors[0]) {
        navigateToSectionError(pubCheck.errors[0]);
      } else {
        containerRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }
      return;
    }

    setPublishGlobalError(null);
    setPublishErrors([]);

    if (
      mode === 'edit' &&
      currentRevision &&
      isSamePageData(currentPageData, currentRevision.DATA)
    ) {
      getMessageApi().info(NO_PUBLISH_DIFF_MSG);
      return;
    }

    setPublishModalOpen(true);
  };

  const handleConfirmPublish = (memo: string) => {
    if (!canEdit) return;
    const trimmedId = mode === 'create' ? draftPageId.trim() : targetPage!.PAGEID;
    const trimmedName = pageName.trim();
    const trimmedDesc = description.trim();
    const normalizedLangs = normalizeLangs(langs);
    const clonedSections = cloneSections(sections);
    const draftData: PageData = {
      schemaVersion: 1,
      langs: normalizedLangs,
      sections: clonedSections,
    };

    publishPageRevision({
      mode,
      pageId: trimmedId,
      pageName: trimmedName,
      description: trimmedDesc || null,
      draftData,
      memo,
    });

    const nextSnapshot: DraftSnapshot = {
      pageId: trimmedId,
      pageName: trimmedName,
      description: trimmedDesc,
      langs: normalizedLangs,
      sections: clonedSections,
    };

    if (mode === 'create') {
      loadedKeyRef.current = `edit:${trimmedId}`;
      setDraftPageId(trimmedId);
      setPageName(trimmedName);
      setDescription(trimmedDesc);
      setLangs(normalizedLangs);
      setSections(clonedSections);
      setSavedSnapshotJson(JSON.stringify(nextSnapshot));
      resetSaveState();
      setPublishModalOpen(false);
      onCreated(trimmedId);
    } else {
      setPageName(trimmedName);
      setDescription(trimmedDesc);
      setLangs(normalizedLangs);
      setSections(clonedSections);
      setSavedSnapshotJson(JSON.stringify(nextSnapshot));
      resetSaveState();
      setPublishModalOpen(false);
    }

    getMessageApi().success('게시했습니다.');
  };

  /** 게시 이력에서 [되돌리기] 완료 후 저장된 NWD_PAGE로 편집 화면 재로딩(dirty 해제) */
  const handleRestoredFromHistory = useCallback(() => {
    if (!targetPageId) return;
    const latestPage =
      useDb.getState().tables.NWD_PAGE.find((p) => p.PAGEID === targetPageId) ??
      null;
    if (latestPage) {
      applyDraftFromPage(latestPage);
    }
  }, [targetPageId, applyDraftFromPage]);

  const handleDeletePage = () => {
    if (mode !== 'edit' || !targetPage || !canEdit) return;
    getModalApi().confirm({
      title: null,
      icon: null,
      content: PAGE_DELETE_CONFIRM_MSG,
      cancelText: '취소',
      okText: '확인',
      okButtonProps: { danger: true },
      centered: true,
      onOk: () => {
        update('NWD_PAGE', targetPage.PAGEID, { USEYN: 'n' });
        getMessageApi().success('페이지를 삭제했습니다.');
        onBackToList();
      },
    });
  };

  const handleRestorePage = () => {
    if (mode !== 'edit' || !targetPage || !perm.update) return;
    update('NWD_PAGE', targetPage.PAGEID, { USEYN: 'y' });
    getMessageApi().success('페이지를 복구했습니다.');
  };

  const handleCancel = async () => {
    if (dirty) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    onBackToList();
  };

  const panelTitle = mode === 'create' ? '페이지 등록' : '페이지 편집';

  return (
    <PagePanel title={panelTitle}>
      <div ref={containerRef} className="pge-editor-root">
        {/* ② 도구 줄 (패널 제목줄 아래 오른쪽) */}
        <div className="pge-editor-toolbar">
          <Button onClick={() => setPreviewOpen(true)}>미리보기</Button>
          <Button onClick={() => setHistoryOpen(true)}>게시 이력</Button>
        </div>

        {/* 게시 검증 오류 요약 상자 (T20 §3 · pge.html #30) */}
        {publishGlobalError && (
          <Alert
            type="error"
            showIcon
            className="pge-publish-error-alert"
            message={publishGlobalError}
          />
        )}

        {publishErrors.length > 0 && (
          <Alert
            type="error"
            showIcon
            className="pge-publish-error-alert"
            message={`게시할 수 없습니다. 비어 있는 필수 항목 ${publishErrors.length}건`}
            description={
              <div className="pge-publish-error-list">
                {publishErrors.slice(0, 10).map((err, idx) => (
                  <button
                    key={`${err.sectionId}:${err.fieldKey}:${err.lang ?? 'common'}:${idx}`}
                    type="button"
                    className="pge-publish-error-link"
                    onClick={() => navigateToSectionError(err)}
                  >
                    {formatPublishErrorLine(err)}
                  </button>
                ))}
                {publishErrors.length > 10 && (
                  <div className="pge-publish-error-more">
                    … 외 {publishErrors.length - 10}건
                  </div>
                )}
              </div>
            }
          />
        )}

        {/* 삭제된 페이지 안내 + 복구 */}
        {isDeleted && (
          <Alert
            type="warning"
            showIcon
            className="pge-deleted-alert"
            message="삭제된 페이지입니다."
            action={
              perm.update ? (
                <Button size="small" onClick={handleRestorePage}>
                  복구
                </Button>
              ) : undefined
            }
          />
        )}

        {/* ① 페이지 정보 */}
        <div className="pge-info-card">
          <div className="pge-info-card-title">페이지 정보</div>
          <div className="sys-form-table">
            {/* 페이지 ID */}
            <div className="sys-form-row">
              <div className="sys-form-th is-required">
                <label htmlFor={pageIdInputId}>페이지 ID</label>
              </div>
              <div className="sys-form-td">
                <div className="sys-form-field">
                  <Input
                    ref={pageIdRef}
                    id={pageIdInputId}
                    value={draftPageId}
                    maxLength={40}
                    placeholder="예: nowda-faq"
                    readOnly={mode === 'edit'}
                    disabled={mode === 'edit' || !canEdit}
                    status={pageIdError ? 'error' : undefined}
                    style={{ width: 260 }}
                    onChange={(e) => {
                      setDraftPageId(e.target.value);
                      if (pageIdError) setPageIdError(null);
                      resetInvalidState();
                    }}
                  />
                  <div className="sys-form-help">
                    사용자 페이지가 이 ID로 블록 데이터를 찾습니다. 만든 뒤 바꿀 수
                    없습니다.
                  </div>
                  {pageIdError && (
                    <div className="sys-form-error" role="alert">
                      {pageIdError}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 페이지명 */}
            <div className="sys-form-row">
              <div className="sys-form-th is-required">
                <label htmlFor={pageNameInputId}>페이지명</label>
              </div>
              <div className="sys-form-td">
                <div className="sys-form-field">
                  <Input
                    ref={pageNameRef}
                    id={pageNameInputId}
                    value={pageName}
                    maxLength={30}
                    showCount
                    disabled={!canEdit}
                    status={pageNameError ? 'error' : undefined}
                    style={{ width: 320 }}
                    onChange={(e) => {
                      setPageName(e.target.value);
                      if (pageNameError) setPageNameError(null);
                      resetInvalidState();
                    }}
                  />
                  {pageNameError && (
                    <div className="sys-form-error" role="alert">
                      {pageNameError}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 설명 */}
            <div className="sys-form-row">
              <div className="sys-form-th">
                <label htmlFor={descInputId}>설명</label>
              </div>
              <div className="sys-form-td">
                <div className="sys-form-field">
                  <Input
                    id={descInputId}
                    value={description}
                    maxLength={100}
                    showCount
                    disabled={!canEdit}
                    style={{ width: 480, maxWidth: '100%' }}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      resetInvalidState();
                    }}
                  />
                </div>
              </div>
            </div>

            {/* 게시 언어 */}
            <div className="sys-form-row">
              <div className="sys-form-th">
                <span>게시 언어</span>
              </div>
              <div className="sys-form-td">
                <div className="sys-form-field">
                  <div className="pge-langs-row">
                    {LANGS.map((lang) => (
                      <Checkbox
                        key={lang.code}
                        checked={lang.code === 'kr' || langs.includes(lang.code)}
                        disabled={lang.code === 'kr' || !canEdit}
                        onChange={(e) =>
                          handleToggleLang(lang.code, e.target.checked)
                        }
                      >
                        {lang.tab}
                      </Checkbox>
                    ))}
                  </div>
                  <div className="sys-form-help">
                    고른 언어는 필수 문구가 모두 있어야 게시됩니다. 고르지 않은 언어는
                    사용자 페이지에서 국문으로 연결됩니다.
                  </div>
                </div>
              </div>
            </div>

            {/* 상태 */}
            <div className="sys-form-row">
              <div className="sys-form-th">
                <span>상태</span>
              </div>
              <div className="sys-form-td">
                <div className="pge-status-line">
                  <PagePublishStateTag state={publishState} />
                  {currentRevision ? (
                    <span className="pge-status-meta">
                      현재 게시본 #{currentRevision.REV_NO} ·{' '}
                      {fmtDateTime(currentRevision.PUBLISHED_AT)} ·{' '}
                      {adminName(tables, currentRevision.PUBLISHED_BY)}
                    </span>
                  ) : (
                    <span className="pge-status-meta">게시한 적 없음</span>
                  )}
                  {targetPage && (
                    <span className="pge-status-meta">
                      · 작성 중 저장 {fmtDateTime(targetPage.DRAFT_CHANGED)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ③ 왼쪽 섹션 목록 + 오른쪽 섹션 편집 */}
        <div className="pge-builder-split">
          <SectionList
            sections={sections}
            selectedId={selectedSectionId}
            canEdit={canEdit}
            errorSectionIds={errorSectionIds}
            onSelect={setSelectedSectionId}
            onReorder={handleReorderSections}
            onToggleHidden={handleToggleHidden}
            onDelete={handleDeleteSection}
            onOpenAdd={() => setAddModalOpen(true)}
          />

          <SectionEditor
            section={selectedSection}
            sectionIndex={selectedSectionIndex}
            allSections={sections}
            publishLangs={currentPageData.langs}
            activeLang={activeLang}
            onActiveLangChange={setActiveLang}
            disabled={!canEdit}
            onChangeSection={handleUpdateSection}
            onTranslateSection={handleTranslateSection}
            onTranslateAllSections={handleTranslateAllSections}
            allocItemId={allocItemId}
            sectionErrors={selectedSectionErrors}
            forceExpand={forceExpand}
            translatedFlags={translatedFlags}
          />
        </div>

        {/* ④ 폼 아래 버튼 */}
        <FormFooter
          left={
            mode === 'edit' && canEdit ? (
              <Button danger onClick={handleDeletePage}>
                삭제
              </Button>
            ) : undefined
          }
        >
          <Button onClick={() => void handleCancel()}>취소</Button>
          {canEdit && (
            <>
              <Button onClick={handlePublishClick}>게시</Button>
              <SaveButton state={saveBtnState} onClick={handleSave} />
            </>
          )}
        </FormFooter>
      </div>

      {/* PGE-02-P01 섹션 추가 팝업 */}
      <AddSectionModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onAdd={handleAddSection}
      />

      {/* PGE-02-P02 미리보기 팝업 (현재 작성 중 내용, 저장 전 포함) */}
      <PreviewModal
        open={previewOpen}
        data={currentPageData}
        targetLabel="작성 중 내용(저장 전 포함)"
        onClose={() => setPreviewOpen(false)}
      />

      {/* PGE-02-P03 게시 이력 팝업 */}
      <HistoryModal
        open={historyOpen}
        pageId={mode === 'edit' ? targetPage?.PAGEID ?? null : null}
        publishedRev={targetPage?.PUBLISHED_REV ?? null}
        canRestore={canEdit}
        onClose={() => setHistoryOpen(false)}
        onRestored={handleRestoredFromHistory}
      />

      {/* PGE-02-P04 게시 확인 팝업 */}
      <PublishModal
        open={publishModalOpen}
        nextRevNo={nextRevNo}
        draftData={currentPageData}
        currentRevisionData={currentRevision?.DATA ?? null}
        onCancel={() => setPublishModalOpen(false)}
        onConfirm={handleConfirmPublish}
      />
    </PagePanel>
  );
}
