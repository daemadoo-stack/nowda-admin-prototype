import { Button, DatePicker, Form, Select, type InputRef } from 'antd';
import type { TextAreaRef } from 'antd/es/input/TextArea';
import dayjs, { type Dayjs } from 'dayjs';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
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
import { ImageUpload } from '../../components/ImageUpload';
import { LangTabs, MockTranslateNotice } from '../../components/LangTabs';
import { PagePanel } from '../../components/PagePanel';
import { RecordIdRow } from '../../components/RecordIdRow';
import { SaveButton, useSaveState } from '../../components/SaveButton';
import { WebEditor } from '../../components/WebEditor';
import { YnRadio } from '../../components/YnRadio';
import { useDb } from '../../data/db';
import {
  activePostAttaches,
  adminName,
  boardCategories,
} from '../../data/selectors';
import type {
  LangCd,
  NwdBoard,
  NwdBoardAttach,
  NwdBoardPost,
  YN,
} from '../../data/types';
import { saveUpload } from '../../lib/fileStore';
import { fmtDateTime } from '../../lib/format';
import { isEditorEmpty } from '../../lib/html';
import { LANGS, type LangInfo } from '../../lib/langs';
import { requiredMsg } from '../../lib/messages';
import { mockTranslate, mockTranslateHtml } from '../../lib/translateMock';
import { AttachList, type AttachDraftItem } from './AttachList';

const MAX_PINNED_COUNT = 5;
const TITLE_MAX_BYTES = 300;
const EXPOSE_REQUIRED_MSG = '노출하는 언어는 제목과 본문을 입력해야 합니다.';

type PostLangEntry = {
  title: string;
  content: string;
  useYn: YN;
};

type PostFormValues = {
  categoryId: string | null;
  pinYn: YN;
  langs: Record<LangCd, PostLangEntry>;
  postStdt: string | null; // 'YYYY-MM-DD HH:mm:00'
  postFndt: string | null; // 'YYYY-MM-DD HH:mm:00'
  thumbnail: string | null;
  useYn: YN;
};

type LangFieldErrors = {
  title?: string;
  content?: string;
};

type PostFormErrors = {
  categoryId?: string;
  pinYn?: string;
  langs?: Partial<Record<LangCd, LangFieldErrors>>;
  postStdt?: string;
  postFndt?: string;
};

type FocusTarget =
  | { kind: 'categoryId' }
  | { kind: 'pinYn' }
  | { kind: 'title'; lang: LangCd }
  | { kind: 'content'; lang: LangCd }
  | { kind: 'postStdt' }
  | { kind: 'postFndt' };

function makeDefaultLangs(): Record<LangCd, PostLangEntry> {
  return {
    kr: { title: '', content: '', useYn: 'y' },
    en: { title: '', content: '', useYn: 'n' },
    jp: { title: '', content: '', useYn: 'n' },
    cn: { title: '', content: '', useYn: 'n' },
    zh: { title: '', content: '', useYn: 'n' },
  };
}

function buildInitialValues(post: NwdBoardPost | null): PostFormValues {
  if (!post) {
    return {
      categoryId: null,
      pinYn: 'n',
      langs: makeDefaultLangs(),
      postStdt: dayjs().format('YYYY-MM-DD HH:mm:00'),
      postFndt: null,
      thumbnail: null,
      useYn: 'y',
    };
  }
  return {
    categoryId: post.CATEGORY_ID,
    pinYn: post.PIN_YN,
    langs: {
      kr: {
        title: post.TITLE_KR ?? '',
        content: post.CONTENT_KR ?? '',
        useYn: post.USEYN_KR,
      },
      en: {
        title: post.TITLE_EN ?? '',
        content: post.CONTENT_EN ?? '',
        useYn: post.USEYN_EN,
      },
      jp: {
        title: post.TITLE_JP ?? '',
        content: post.CONTENT_JP ?? '',
        useYn: post.USEYN_JP,
      },
      cn: {
        title: post.TITLE_CN ?? '',
        content: post.CONTENT_CN ?? '',
        useYn: post.USEYN_CN,
      },
      zh: {
        title: post.TITLE_ZH ?? '',
        content: post.CONTENT_ZH ?? '',
        useYn: post.USEYN_ZH,
      },
    },
    postStdt: post.POST_STDT,
    postFndt: post.POST_FNDT,
    thumbnail: post.THUMBNAIL,
    useYn: post.USEYN,
  };
}

function toAttachDrafts(rows: readonly NwdBoardAttach[]): AttachDraftItem[] {
  return rows.map((row) => ({
    kind: 'existing',
    localKey: row.ATTACHID,
    attachId: row.ATTACHID,
    filePath: row.FILE_PATH,
    fileName: row.FILE_NAME,
    fileSize: row.FILE_SIZE,
    sortOrder: row.SORT_ORDER,
  }));
}

function normalizeHtmlForCompare(html: string): string {
  return isEditorEmpty(html) ? '' : html;
}

function isSameValues(a: PostFormValues, b: PostFormValues): boolean {
  if (
    a.categoryId !== b.categoryId ||
    a.pinYn !== b.pinYn ||
    a.postStdt !== b.postStdt ||
    a.postFndt !== b.postFndt ||
    a.thumbnail !== b.thumbnail ||
    a.useYn !== b.useYn
  ) {
    return false;
  }
  for (const lang of LANGS) {
    const la = a.langs[lang.code];
    const lb = b.langs[lang.code];
    if (
      la.title !== lb.title ||
      la.useYn !== lb.useYn ||
      normalizeHtmlForCompare(la.content) !== normalizeHtmlForCompare(lb.content)
    ) {
      return false;
    }
  }
  return true;
}

function isSameAttaches(
  a: readonly AttachDraftItem[],
  b: readonly AttachDraftItem[]
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].kind !== b[i].kind || a[i].localKey !== b[i].localKey) {
      return false;
    }
  }
  return true;
}

function parseDateTimeValue(val: string | null | undefined): Dayjs | null {
  if (!val) return null;
  const d = dayjs(val);
  return d.isValid() ? d : null;
}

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

export type PostFormProps = {
  board: NwdBoard;
  mode: 'create' | 'edit';
  postId: string | null;
  onBackToList: () => void;
  onCreated: (newPostId: string) => void;
};

/**
 * BRD-04 게시글 등록·수정 (기획서 6.18절, brd.html BRD-04)
 */
export function PostForm({
  board,
  mode,
  postId,
  onBackToList,
  onCreated,
}: PostFormProps) {
  const perm = usePerm();
  const tables = useDb((s) => s.tables);

  const useMultilang = board.USE_MULTILANG_YN === 'y';
  const useCategory = board.USE_CATEGORY_YN === 'y';
  const usePeriod = board.USE_PERIOD_YN === 'y';
  const useAttach = board.USE_ATTACH_YN === 'y';

  const targetPost = useMemo(
    () =>
      mode === 'edit' && postId
        ? tables.NWD_BOARD_POST.find(
            (p) => p.POSTID === postId && p.BOARD_ID === board.BOARD_ID
          ) ?? null
        : null,
    [mode, postId, tables.NWD_BOARD_POST, board.BOARD_ID]
  );

  const [values, setValues] = useState<PostFormValues>(() => {
    const initialPost =
      mode === 'edit' && postId
        ? useDb
            .getState()
            .tables.NWD_BOARD_POST.find(
              (p) => p.POSTID === postId && p.BOARD_ID === board.BOARD_ID
            ) ?? null
        : null;
    return buildInitialValues(initialPost);
  });
  const [savedSnapshot, setSavedSnapshot] = useState<PostFormValues>(() => values);

  const [attaches, setAttaches] = useState<AttachDraftItem[]>(() => {
    if (mode !== 'edit' || !postId) return [];
    return toAttachDrafts(activePostAttaches(useDb.getState().tables, postId));
  });
  const [savedAttaches, setSavedAttaches] = useState<AttachDraftItem[]>(() => attaches);

  const [activeLang, setActiveLang] = useState<LangCd>('kr');
  const [translatedLangs, setTranslatedLangs] = useState<Partial<Record<LangCd, boolean>>>({});
  const [errors, setErrors] = useState<PostFormErrors>({});
  const [focusTick, setFocusTick] = useState(0);
  const saveState = useSaveState();

  const canEdit = perm.update;
  const canEditRef = useRef(canEdit);
  canEditRef.current = canEdit;
  const isMountedRef = useRef(true);
  const savingRef = useRef(false);
  const pendingFocusRef = useRef<FocusTarget | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const categoryInputId = useId();
  const postStdtInputId = useId();
  const postFndtInputId = useId();
  const plainTitleInputId = useId();
  const langTitleBaseId = useId();

  const categoryWrapRef = useRef<HTMLDivElement>(null);
  const pinWrapRef = useRef<HTMLDivElement>(null);
  const plainTitleRef = useRef<InputRef | TextAreaRef>(null);
  const langTitleRefs = useRef<Partial<Record<LangCd, InputRef | TextAreaRef | null>>>({});
  const plainContentWrapRef = useRef<HTMLDivElement>(null);
  const langContentWrapRefs = useRef<Partial<Record<LangCd, HTMLDivElement | null>>>({});
  const postStdtWrapRef = useRef<HTMLDivElement>(null);
  const postFndtWrapRef = useRef<HTMLDivElement>(null);

  const isDirty =
    canEdit &&
    (!isSameValues(values, savedSnapshot) ||
      (useAttach && !isSameAttaches(attaches, savedAttaches)));
  useUnsavedGuard(isDirty);

  // 오류 발생 시 해당 탭으로 전환된 뒤 첫 오류 입력란으로 스크롤·포커스 (D-15⑥, R-07)
  useEffect(() => {
    if (focusTick === 0) return;
    const target = pendingFocusRef.current;
    if (!target) return;
    pendingFocusRef.current = null;

    const timer = window.setTimeout(() => {
      if (target.kind === 'categoryId') {
        categoryWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        categoryWrapRef.current?.querySelector<HTMLElement>('input, [role="combobox"]')?.focus();
      } else if (target.kind === 'pinYn') {
        pinWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        pinWrapRef.current?.querySelector<HTMLElement>('input[type="radio"]')?.focus();
      } else if (target.kind === 'title') {
        const ref = useMultilang ? langTitleRefs.current[target.lang] : plainTitleRef.current;
        ref?.focus();
        const domEl =
          (ref as InputRef | null)?.input ??
          (ref as TextAreaRef | null)?.resizableTextArea?.textArea ??
          null;
        domEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (target.kind === 'content') {
        const wrap = useMultilang
          ? langContentWrapRefs.current[target.lang]
          : plainContentWrapRef.current;
        wrap?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        wrap?.querySelector<HTMLElement>('.ProseMirror, textarea')?.focus();
      } else if (target.kind === 'postStdt') {
        postStdtWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        postStdtWrapRef.current?.querySelector<HTMLElement>('input')?.focus();
      } else if (target.kind === 'postFndt') {
        postFndtWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        postFndtWrapRef.current?.querySelector<HTMLElement>('input')?.focus();
      }
    }, 30);

    return () => window.clearTimeout(timer);
  }, [focusTick, useMultilang]);

  // 분류 선택지: 사용 중 분류(SORT_ORDER 순) + 저장/선택된 분류가 사용 안 함이면 '(사용 안 함)'으로 포함
  const categoryOptions = useMemo(() => {
    const allCats = boardCategories(tables, board.BOARD_ID);
    const activeCats = allCats.filter((c) => c.USEYN === 'y');
    const opts = activeCats.map((c) => ({
      value: c.CATEGORY_ID,
      label: c.CATEGORY_NAME_KR,
    }));

    const selectedIds = new Set<string>();
    if (targetPost?.CATEGORY_ID) selectedIds.add(targetPost.CATEGORY_ID);
    if (values.categoryId) selectedIds.add(values.categoryId);

    for (const catId of selectedIds) {
      if (opts.some((o) => o.value === catId)) continue;
      const inactive = allCats.find((c) => c.CATEGORY_ID === catId);
      if (inactive) {
        opts.push({
          value: inactive.CATEGORY_ID,
          label: `${inactive.CATEGORY_NAME_KR} (사용 안 함)`,
        });
      }
    }
    return opts;
  }, [tables, board.BOARD_ID, targetPost?.CATEGORY_ID, values.categoryId]);

  const errorLangs = useMemo<LangCd[]>(() => {
    if (!errors.langs) return [];
    return LANGS.map((l) => l.code).filter((code) => {
      const le = errors.langs?.[code];
      return Boolean(le && (le.title || le.content));
    });
  }, [errors.langs]);

  const clearLangError = (langCode: LangCd, fields: Array<'title' | 'content'>) => {
    setErrors((prev) => {
      const langErr = prev.langs?.[langCode];
      if (!langErr) return prev;
      const nextLangErr: LangFieldErrors = { ...langErr };
      let changed = false;
      for (const f of fields) {
        if (nextLangErr[f]) {
          delete nextLangErr[f];
          changed = true;
        }
      }
      if (!changed) return prev;
      const nextLangs = { ...prev.langs };
      if (Object.keys(nextLangErr).length === 0) {
        delete nextLangs[langCode];
      } else {
        nextLangs[langCode] = nextLangErr;
      }
      const next: PostFormErrors = { ...prev };
      if (Object.keys(nextLangs).length === 0) {
        delete next.langs;
      } else {
        next.langs = nextLangs;
      }
      return next;
    });
  };

  const handleCategoryChange = (nextId: string) => {
    setValues((prev) => ({ ...prev, categoryId: nextId }));
    setErrors((prev) => {
      if (!prev.categoryId) return prev;
      const next = { ...prev };
      delete next.categoryId;
      return next;
    });
    saveState.reset();
  };

  const handlePinChange = (nextPin: YN) => {
    setValues((prev) => ({ ...prev, pinYn: nextPin }));
    setErrors((prev) => {
      if (!prev.pinYn) return prev;
      const next = { ...prev };
      delete next.pinYn;
      return next;
    });
    saveState.reset();
  };

  const handleLangFieldChange = (
    langCode: LangCd,
    field: 'title' | 'content' | 'useYn',
    nextVal: string
  ) => {
    setValues((prev) => ({
      ...prev,
      langs: {
        ...prev.langs,
        [langCode]: {
          ...prev.langs[langCode],
          [field]: nextVal,
        },
      },
    }));

    if (field === 'title' || field === 'content') {
      clearLangError(langCode, [field]);
      if (langCode !== 'kr') {
        setTranslatedLangs((prev) => {
          if (!prev[langCode]) return prev;
          const next = { ...prev };
          delete next[langCode];
          return next;
        });
      }
    } else if (langCode !== 'kr' && field === 'useYn' && nextVal === 'n') {
      // 외국어 노출을 끄면 필수 노출 오류 해제 (바이트 초과는 유지되거나 재검증)
      clearLangError(langCode, ['title', 'content']);
    }

    saveState.reset();
  };

  const handlePostStdtChange = (d: Dayjs | null) => {
    const formatted = d ? d.format('YYYY-MM-DD HH:mm:00') : null;
    setValues((prev) => ({ ...prev, postStdt: formatted }));
    setErrors((prev) => {
      if (!prev.postStdt && !prev.postFndt) return prev;
      const next = { ...prev };
      delete next.postStdt;
      delete next.postFndt;
      return next;
    });
    saveState.reset();
  };

  const handlePostFndtChange = (d: Dayjs | null) => {
    const formatted = d ? d.format('YYYY-MM-DD HH:mm:00') : null;
    setValues((prev) => ({ ...prev, postFndt: formatted }));
    setErrors((prev) => {
      if (!prev.postFndt) return prev;
      const next = { ...prev };
      delete next.postFndt;
      return next;
    });
    saveState.reset();
  };

  const handleThumbnailChange = (nextPath: string | null) => {
    setValues((prev) => ({ ...prev, thumbnail: nextPath }));
    saveState.reset();
  };

  const handleAddAttachFiles = (files: File[]) => {
    const added: AttachDraftItem[] = files.map((file, idx) => ({
      kind: 'pending',
      localKey: `pending_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 8)}`,
      file,
      fileName: file.name,
      fileSize: file.size,
    }));
    setAttaches((prev) => [...prev, ...added]);
    saveState.reset();
  };

  const handleRemoveAttach = (localKey: string) => {
    setAttaches((prev) => prev.filter((item) => item.localKey !== localKey));
    saveState.reset();
  };

  const handleUseYnChange = (nextUseYn: YN) => {
    setValues((prev) => ({ ...prev, useYn: nextUseYn }));
    saveState.reset();
  };

  // [국문에서 자동 번역] (4.7절·T11과 동일 규칙, 대상 제목·본문)
  const handleTranslate = async (lang: LangInfo) => {
    if (!canEdit || lang.code === 'kr') return;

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
            ...prevEntry,
            title: tTitle !== null ? tTitle : prevEntry.title,
            content: tContent !== null ? tContent : prevEntry.content,
          },
        },
      };
    });

    const clearedFields: Array<'title' | 'content'> = [];
    if (tTitle !== null) clearedFields.push('title');
    if (tContent !== null) clearedFields.push('content');
    if (clearedFields.length > 0) {
      clearLangError(lang.code, clearedFields);
    }

    setTranslatedLangs((prev) => ({ ...prev, [lang.code]: true }));
    saveState.reset();
  };

  const handleSave = async () => {
    if (!canEdit || savingRef.current) return;

    const db = useDb.getState();
    const freshBoard = db.tables.NWD_BOARD.find((b) => b.BOARD_ID === board.BOARD_ID);
    if (!freshBoard || freshBoard.USEYN !== 'y') {
      getMessageApi().error('게시판을 찾을 수 없습니다.');
      return;
    }

    const freshPost =
      mode === 'edit' && postId
        ? db.tables.NWD_BOARD_POST.find(
            (p) => p.POSTID === postId && p.BOARD_ID === freshBoard.BOARD_ID
          ) ?? null
        : null;

    if (mode === 'edit' && !freshPost) {
      getMessageApi().error('게시글을 찾을 수 없습니다.');
      return;
    }

    const nextErrors: PostFormErrors = {};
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

    // 1. ② 분류·상단 고정
    if (useCategory) {
      if (!values.categoryId) {
        nextErrors.categoryId = requiredMsg('분류', 'select');
        setFirstFocus({ kind: 'categoryId' });
      }
      if (values.pinYn === 'y') {
        const otherPinnedCount = db.tables.NWD_BOARD_POST.filter(
          (p) =>
            p.BOARD_ID === freshBoard.BOARD_ID &&
            p.POSTID !== (mode === 'edit' ? postId : null) &&
            p.USEYN === 'y' &&
            p.PIN_YN === 'y'
        ).length;
        if (otherPinnedCount >= MAX_PINNED_COUNT) {
          nextErrors.pinYn = `상단 고정은 ${MAX_PINNED_COUNT}건까지입니다.`;
          setFirstFocus({ kind: 'pinYn' });
        }
      }
    }

    // 2. 내용 (① 다국어 Y / N)
    if (useMultilang) {
      for (const lang of LANGS) {
        const entry = values.langs[lang.code];
        const trimmedTitle = entry.title.trim();
        const emptyBody = isEditorEmpty(entry.content);

        if (lang.code === 'kr') {
          if (!trimmedTitle) {
            markLangError('kr', 'title', requiredMsg('제목', 'input'));
          } else if (byteLength(entry.title) > TITLE_MAX_BYTES) {
            markLangError(
              'kr',
              'title',
              `최대 ${TITLE_MAX_BYTES} byte(${bytesHint(TITLE_MAX_BYTES)})까지 입력할 수 있습니다.`
            );
          }
          if (emptyBody) {
            markLangError('kr', 'content', requiredMsg('본문', 'input'));
          }
        } else {
          if (byteLength(entry.title) > TITLE_MAX_BYTES) {
            markLangError(
              lang.code,
              'title',
              `최대 ${TITLE_MAX_BYTES} byte(${bytesHint(TITLE_MAX_BYTES)})까지 입력할 수 있습니다.`
            );
          } else if (entry.useYn === 'y' && !trimmedTitle) {
            markLangError(lang.code, 'title', EXPOSE_REQUIRED_MSG);
          }
          if (entry.useYn === 'y' && emptyBody) {
            markLangError(lang.code, 'content', EXPOSE_REQUIRED_MSG);
          }
        }
      }
    } else {
      const kr = values.langs.kr;
      if (!kr.title.trim()) {
        markLangError('kr', 'title', requiredMsg('제목', 'input'));
      } else if (byteLength(kr.title) > TITLE_MAX_BYTES) {
        markLangError(
          'kr',
          'title',
          `최대 ${TITLE_MAX_BYTES} byte(${bytesHint(TITLE_MAX_BYTES)})까지 입력할 수 있습니다.`
        );
      }
      if (isEditorEmpty(kr.content)) {
        markLangError('kr', 'content', requiredMsg('본문', 'input'));
      }
    }

    if (Object.keys(langErrors).length > 0) {
      nextErrors.langs = langErrors;
    }

    // 3. ③ 게시 기간·예약
    if (usePeriod) {
      if (!values.postStdt) {
        nextErrors.postStdt = requiredMsg('게시 시작 일시', 'input');
        setFirstFocus({ kind: 'postStdt' });
      }
      if (values.postStdt && values.postFndt && !(values.postFndt > values.postStdt)) {
        nextErrors.postFndt = '게시 종료 일시는 게시 시작 일시보다 뒤여야 합니다.';
        setFirstFocus({ kind: 'postFndt' });
      }
    }

    if (
      nextErrors.categoryId ||
      nextErrors.pinYn ||
      nextErrors.langs ||
      nextErrors.postStdt ||
      nextErrors.postFndt
    ) {
      setErrors(nextErrors);
      saveState.setInvalid();
      if (useMultilang && firstErrorLang) {
        setActiveLang(firstErrorLang);
      }
      pendingFocusRef.current = firstFocus;
      setFocusTick((t) => t + 1);
      return;
    }

    // FK 확인: 분류가 같은 게시판의 분류인지 확인
    if (useCategory && values.categoryId) {
      const validCat = db.tables.NWD_BOARD_CATEGORY.some(
        (c) => c.CATEGORY_ID === values.categoryId && c.BOARD_ID === freshBoard.BOARD_ID
      );
      if (!validCat) {
        getMessageApi().error('연결할 대상을 찾을 수 없습니다.');
        saveState.setInvalid();
        return;
      }
    }

    savingRef.current = true;
    try {
      // 첨부 pending 파일 업로드 먼저 수행 (④ Y일 때만)
      const uploadedPending = new Map<string, string>();
      if (useAttach) {
        for (const item of attaches) {
          if (item.kind === 'pending') {
            const { path } = await saveUpload(item.file);
            uploadedPending.set(item.localKey, path);
          }
        }
      }

      if (!isMountedRef.current) return;

      const normOptText = (s: string) => {
        const t = s.trim();
        return t.length > 0 ? t : null;
      };
      const normOptHtml = (h: string) => (isEditorEmpty(h) ? null : h);

      // 꺼진 설정의 컬럼은 저장된 값 그대로 유지 (신규는 기본값)
      const finalCategoryId = useCategory
        ? values.categoryId
        : (freshPost?.CATEGORY_ID ?? null);
      const finalPinYn: YN = useCategory
        ? values.pinYn
        : (freshPost?.PIN_YN ?? 'n');
      const finalPostStdt = usePeriod
        ? values.postStdt
        : (freshPost?.POST_STDT ?? null);
      const finalPostFndt = usePeriod
        ? values.postFndt
        : (freshPost?.POST_FNDT ?? null);
      const finalThumbnail = useAttach
        ? values.thumbnail
        : (freshPost?.THUMBNAIL ?? null);

      const postPayload = {
        CATEGORY_ID: finalCategoryId,
        PIN_YN: finalPinYn,
        POST_STDT: finalPostStdt,
        POST_FNDT: finalPostFndt,
        THUMBNAIL: finalThumbnail,
        TITLE_KR: values.langs.kr.title.trim(),
        TITLE_EN: useMultilang
          ? normOptText(values.langs.en.title)
          : (freshPost?.TITLE_EN ?? null),
        TITLE_JP: useMultilang
          ? normOptText(values.langs.jp.title)
          : (freshPost?.TITLE_JP ?? null),
        TITLE_CN: useMultilang
          ? normOptText(values.langs.cn.title)
          : (freshPost?.TITLE_CN ?? null),
        TITLE_ZH: useMultilang
          ? normOptText(values.langs.zh.title)
          : (freshPost?.TITLE_ZH ?? null),
        CONTENT_KR: values.langs.kr.content,
        CONTENT_EN: useMultilang
          ? normOptHtml(values.langs.en.content)
          : (freshPost?.CONTENT_EN ?? null),
        CONTENT_JP: useMultilang
          ? normOptHtml(values.langs.jp.content)
          : (freshPost?.CONTENT_JP ?? null),
        CONTENT_CN: useMultilang
          ? normOptHtml(values.langs.cn.content)
          : (freshPost?.CONTENT_CN ?? null),
        CONTENT_ZH: useMultilang
          ? normOptHtml(values.langs.zh.content)
          : (freshPost?.CONTENT_ZH ?? null),
        USEYN_KR: useMultilang ? values.langs.kr.useYn : ('y' as YN),
        USEYN_EN: useMultilang
          ? values.langs.en.useYn
          : (freshPost?.USEYN_EN ?? ('n' as YN)),
        USEYN_JP: useMultilang
          ? values.langs.jp.useYn
          : (freshPost?.USEYN_JP ?? ('n' as YN)),
        USEYN_CN: useMultilang
          ? values.langs.cn.useYn
          : (freshPost?.USEYN_CN ?? ('n' as YN)),
        USEYN_ZH: useMultilang
          ? values.langs.zh.useYn
          : (freshPost?.USEYN_ZH ?? ('n' as YN)),
        USEYN: values.useYn,
      };

      const latestDb = useDb.getState();
      let targetPostId: string;
      if (mode === 'create') {
        targetPostId = latestDb.nextId('PST', 6);
        latestDb.insert('NWD_BOARD_POST', {
          POSTID: targetPostId,
          BOARD_ID: freshBoard.BOARD_ID,
          ...postPayload,
        });
      } else {
        targetPostId = freshPost!.POSTID;
        latestDb.update('NWD_BOARD_POST', targetPostId, postPayload);
      }

      // ④ 첨부 반영 (④ N이면 기존 첨부 행 건드리지 않음)
      let nextSavedAttaches = savedAttaches;
      if (useAttach) {
        const keptExistingIds = new Set<string>(
          attaches
            .filter((item): item is Extract<AttachDraftItem, { kind: 'existing' }> => item.kind === 'existing')
            .map((item) => item.attachId)
        );

        // 기존 활성 첨부 중 화면에서 삭제된 행 → USEYN 'n'
        const currentDbAttaches = useDb
          .getState()
          .tables.NWD_BOARD_ATTACH.filter((a) => a.POSTID === targetPostId);

        let maxSortOrder = currentDbAttaches.reduce(
          (max, a) => (a.SORT_ORDER > max ? a.SORT_ORDER : max),
          0
        );

        for (const row of currentDbAttaches) {
          if (row.USEYN === 'y' && !keptExistingIds.has(row.ATTACHID)) {
            useDb.getState().update('NWD_BOARD_ATTACH', row.ATTACHID, { USEYN: 'n' });
          }
        }

        // 추가 예정 첨부 → NWD_BOARD_ATTACH insert
        const persistedAttaches: AttachDraftItem[] = [];
        for (const item of attaches) {
          if (item.kind === 'existing') {
            persistedAttaches.push(item);
          } else {
            const uploadedPath = uploadedPending.get(item.localKey);
            if (!uploadedPath) continue;
            maxSortOrder += 1;
            const newAttachId = useDb.getState().nextId('BAT', 8);
            useDb.getState().insert('NWD_BOARD_ATTACH', {
              ATTACHID: newAttachId,
              POSTID: targetPostId,
              FILE_PATH: uploadedPath,
              FILE_NAME: item.fileName,
              FILE_SIZE: item.fileSize,
              SORT_ORDER: maxSortOrder,
              USEYN: 'y',
            });
            persistedAttaches.push({
              kind: 'existing',
              localKey: newAttachId,
              attachId: newAttachId,
              filePath: uploadedPath,
              fileName: item.fileName,
              fileSize: item.fileSize,
              sortOrder: maxSortOrder,
            });
          }
        }
        nextSavedAttaches = persistedAttaches;
        setAttaches(persistedAttaches);
        setSavedAttaches(persistedAttaches);
      }

      const normalizedValues: PostFormValues = {
        ...values,
        categoryId: finalCategoryId,
        pinYn: finalPinYn,
        postStdt: finalPostStdt,
        postFndt: finalPostFndt,
        thumbnail: finalThumbnail,
        langs: {
          kr: {
            title: postPayload.TITLE_KR,
            content: postPayload.CONTENT_KR ?? '',
            useYn: postPayload.USEYN_KR,
          },
          en: {
            title: postPayload.TITLE_EN ?? '',
            content: postPayload.CONTENT_EN ?? '',
            useYn: postPayload.USEYN_EN,
          },
          jp: {
            title: postPayload.TITLE_JP ?? '',
            content: postPayload.CONTENT_JP ?? '',
            useYn: postPayload.USEYN_JP,
          },
          cn: {
            title: postPayload.TITLE_CN ?? '',
            content: postPayload.CONTENT_CN ?? '',
            useYn: postPayload.USEYN_CN,
          },
          zh: {
            title: postPayload.TITLE_ZH ?? '',
            content: postPayload.CONTENT_ZH ?? '',
            useYn: postPayload.USEYN_ZH,
          },
        },
        useYn: postPayload.USEYN,
      };

      void nextSavedAttaches;
      setErrors({});
      setValues(normalizedValues);
      setSavedSnapshot(normalizedValues);
      setTranslatedLangs({});
      saveState.setSaved();
      getMessageApi().success('게시글을 저장했습니다.');

      if (mode === 'create') {
        onCreated(targetPostId);
      }
    } catch {
      getMessageApi().error('파일을 저장하지 못했습니다.');
      saveState.setInvalid();
    } finally {
      savingRef.current = false;
    }
  };

  const handleCancel = async () => {
    if (isDirty) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    onBackToList();
  };

  const panelTitle = mode === 'create' ? '게시글 등록' : '게시글 수정';

  const renderLangTabBody = (lang: LangInfo) => {
    const entry = values.langs[lang.code];
    const langErr = errors.langs?.[lang.code];
    const isKr = lang.code === 'kr';
    const isRequired = isKr || entry.useYn === 'y';
    const titleId = `${langTitleBaseId}-${lang.code}`;

    return (
      <div className="brd-lang-pane">
        {!isKr && translatedLangs[lang.code] && <MockTranslateNotice />}

        <div className="sys-form-table">
          {/* 제목 */}
          <div className="sys-form-row">
            <div className={`sys-form-th${isRequired ? ' is-required' : ''}`}>
              <label htmlFor={titleId}>제목</label>
            </div>
            <div className="sys-form-td">
              <div className="sys-form-field">
                <ByteLimitInput
                  ref={(node) => {
                    langTitleRefs.current[lang.code] = node;
                  }}
                  id={titleId}
                  value={entry.title}
                  onChange={(val) => handleLangFieldChange(lang.code, 'title', val)}
                  maxBytes={TITLE_MAX_BYTES}
                  disabled={!canEdit}
                  status={langErr?.title ? 'error' : undefined}
                />
                {langErr?.title && (
                  <div className="sys-form-error" role="alert">
                    {langErr.title}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 본문 */}
          <div className="sys-form-row">
            <div className={`sys-form-th${isRequired ? ' is-required' : ''}`}>
              <span>본문</span>
            </div>
            <div className="sys-form-td">
              <div
                className="sys-form-field"
                ref={(node) => {
                  langContentWrapRefs.current[lang.code] = node;
                }}
              >
                <WebEditor
                  value={entry.content}
                  onChange={(html) => handleLangFieldChange(lang.code, 'content', html)}
                  minHeight={300}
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
              <span>해당 언어 앱 노출</span>
            </div>
            <div className="sys-form-td">
              <div className="sys-form-field">
                <YnRadio
                  aria-label={`${lang.tab} 해당 언어 앱 노출`}
                  value={entry.useYn}
                  onChange={(val) => handleLangFieldChange(lang.code, 'useYn', val)}
                  disabled={!canEdit}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const krErr = errors.langs?.kr;

  return (
    <PagePanel title={panelTitle}>
      <RecordIdRow value={mode === 'edit' ? postId : null} />

      <Form component="div" disabled={!canEdit} className="sys-antd-form brd-post-form">
        {/* ② 분류 · 상단 고정 */}
        {useCategory && (
          <div className="brd-section-card">
            <div className="sys-form-table">
              {/* 분류 */}
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <label htmlFor={categoryInputId}>분류</label>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field" ref={categoryWrapRef}>
                    <Select<string>
                      id={categoryInputId}
                      aria-label="분류"
                      placeholder="분류를 선택하세요"
                      value={values.categoryId ?? undefined}
                      options={categoryOptions}
                      disabled={!canEdit}
                      status={errors.categoryId ? 'error' : undefined}
                      onChange={handleCategoryChange}
                      style={{ width: 220 }}
                    />
                    {errors.categoryId && (
                      <div className="sys-form-error" role="alert">
                        {errors.categoryId}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 상단 고정 */}
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <span>상단 고정</span>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field" ref={pinWrapRef}>
                    <YnRadio
                      aria-label="상단 고정"
                      value={values.pinYn}
                      onChange={handlePinChange}
                      disabled={!canEdit}
                    />
                    <div className="sys-form-help">
                      Y면 목록과 앱 맨 위에 보입니다.
                    </div>
                    {errors.pinYn && (
                      <div className="sys-form-error" role="alert">
                        {errors.pinYn}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 내용 (① 다국어 Y / N) */}
        <div className="brd-section-card">
          <div className="brd-section-title">내용</div>
          {useMultilang ? (
            <LangTabs
              mode="translate"
              activeLang={activeLang}
              onActiveLangChange={setActiveLang}
              errorLangs={errorLangs}
              disabled={!canEdit}
              onTranslate={handleTranslate}
              render={renderLangTabBody}
            />
          ) : (
            <div className="sys-form-table">
              {/* 제목 (국문) */}
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <label htmlFor={plainTitleInputId}>제목</label>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field">
                    <ByteLimitInput
                      ref={plainTitleRef}
                      id={plainTitleInputId}
                      value={values.langs.kr.title}
                      onChange={(val) => handleLangFieldChange('kr', 'title', val)}
                      maxBytes={TITLE_MAX_BYTES}
                      disabled={!canEdit}
                      status={krErr?.title ? 'error' : undefined}
                    />
                    {krErr?.title && (
                      <div className="sys-form-error" role="alert">
                        {krErr.title}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 본문 (국문) */}
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <span>본문</span>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field" ref={plainContentWrapRef}>
                    <WebEditor
                      value={values.langs.kr.content}
                      onChange={(html) => handleLangFieldChange('kr', 'content', html)}
                      minHeight={300}
                      disabled={!canEdit}
                      status={krErr?.content ? 'error' : undefined}
                    />
                    {krErr?.content && (
                      <div className="sys-form-error" role="alert">
                        {krErr.content}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ③ 게시 기간 */}
        {usePeriod && (
          <div className="brd-section-card">
            <div className="brd-section-title">게시 기간</div>
            <div className="sys-form-table">
              {/* 게시 시작 일시 */}
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <label htmlFor={postStdtInputId}>게시 시작 일시</label>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field" ref={postStdtWrapRef}>
                    <DatePicker
                      id={postStdtInputId}
                      aria-label="게시 시작 일시"
                      showTime={{ format: 'HH:mm' }}
                      format="YYYY-MM-DD HH:mm"
                      needConfirm={false}
                      value={parseDateTimeValue(values.postStdt)}
                      onChange={handlePostStdtChange}
                      disabled={!canEdit}
                      status={errors.postStdt ? 'error' : undefined}
                      style={{ width: 210 }}
                    />
                    <div className="sys-form-help">
                      시작 일시를 앞으로 정하면 그때부터 보입니다(예약 게시). 종료 일시를 비우면 계속 보입니다.
                    </div>
                    {errors.postStdt && (
                      <div className="sys-form-error" role="alert">
                        {errors.postStdt}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 게시 종료 일시 */}
              <div className="sys-form-row">
                <div className="sys-form-th">
                  <label htmlFor={postFndtInputId}>게시 종료 일시</label>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field" ref={postFndtWrapRef}>
                    <DatePicker
                      id={postFndtInputId}
                      aria-label="게시 종료 일시"
                      showTime={{ format: 'HH:mm' }}
                      format="YYYY-MM-DD HH:mm"
                      needConfirm={false}
                      allowClear
                      value={parseDateTimeValue(values.postFndt)}
                      onChange={handlePostFndtChange}
                      disabled={!canEdit}
                      status={errors.postFndt ? 'error' : undefined}
                      style={{ width: 210 }}
                    />
                    {errors.postFndt && (
                      <div className="sys-form-error" role="alert">
                        {errors.postFndt}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ④ 첨부 (대표 이미지 · 첨부파일) */}
        {useAttach && (
          <div className="brd-section-card">
            <div className="brd-section-title">첨부</div>
            <div className="sys-form-table">
              {/* 대표 이미지 */}
              <div className="sys-form-row">
                <div className="sys-form-th">
                  <span>대표 이미지</span>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field">
                    <ImageUpload
                      value={values.thumbnail}
                      onChange={handleThumbnailChange}
                      maxSizeMB={5}
                      recommend={{
                        width: 600,
                        height: 400,
                        note: '앱 게시글 목록에 작게 보입니다.',
                      }}
                      disabled={!canEdit}
                    />
                  </div>
                </div>
              </div>

              {/* 첨부파일 */}
              <div className="sys-form-row">
                <div className="sys-form-th">
                  <span>첨부파일</span>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field">
                    <AttachList
                      items={attaches}
                      maxCount={board.ATTACH_MAX_CNT}
                      disabled={!canEdit}
                      onAddFiles={handleAddAttachFiles}
                      onRemove={handleRemoveAttach}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 게시 (사용여부) · 등록 정보 */}
        <div className="brd-section-card">
          <div className="sys-form-table">
            <div className="sys-form-row">
              <div className="sys-form-th is-required">
                <span>사용여부</span>
              </div>
              <div className="sys-form-td">
                <div className="sys-form-field">
                  <YnRadio
                    aria-label="사용여부"
                    value={values.useYn}
                    onChange={handleUseYnChange}
                    disabled={!canEdit}
                  />
                  <div className="sys-form-help">
                    N이면 앱에 보이지 않습니다(미게시).
                  </div>
                </div>
              </div>
            </div>

            {mode === 'edit' && targetPost && (
              <div className="sys-form-row">
                <div className="sys-form-th">
                  <span>등록 정보</span>
                </div>
                <div className="sys-form-td">
                  <div className="brd-audit-line">
                    등록 {fmtDateTime(targetPost.CREATED)}{' '}
                    {adminName(tables, targetPost.OWNER)} · 수정{' '}
                    {fmtDateTime(targetPost.CHANGED)}{' '}
                    {adminName(tables, targetPost.MODIFIER)}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </Form>

      <FormFooter>
        <Button onClick={() => void handleCancel()}>취소</Button>
        {canEdit && (
          <SaveButton state={saveState.state} onClick={() => void handleSave()} />
        )}
      </FormFooter>
    </PagePanel>
  );
}
