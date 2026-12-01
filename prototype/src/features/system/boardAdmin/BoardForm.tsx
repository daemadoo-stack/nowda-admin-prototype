import { Alert, Button, Form, Input, InputNumber, Table, type InputRef } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { InputNumberRef } from 'rc-input-number';
import { useId, useMemo, useRef, useState } from 'react';
import { usePerm } from '../../../app/permission';
import {
  confirmUnsaved,
  getMessageApi,
  getModalApi,
  useUnsavedGuard,
} from '../../../app/unsaved';
import { FormFooter } from '../../../components/FormFooter';
import { PagePanel } from '../../../components/PagePanel';
import { SaveButton, useSaveState } from '../../../components/SaveButton';
import { YnRadio } from '../../../components/YnRadio';
import { YnTag } from '../../../components/YnTag';
import { useDb } from '../../../data/db';
import { boardCategoryLangs } from '../../../data/selectors';
import type { NwdBoard, NwdBoardCategory, YN } from '../../../data/types';
import { fmtNumber } from '../../../lib/format';
import { dupMsg, requiredMsg } from '../../../lib/messages';
import { CategoryModal, type CategoryDraft } from './CategoryModal';

const BOARD_ID_REGEX = /^[a-z][a-z0-9]{1,19}$/;
const MAX_BOARD_NAME_LEN = 20;
const MAX_DESC_LEN = 100;
const MIN_SORT_ORDER = 1;
const MAX_SORT_ORDER = 999;
const MIN_ATTACH_CNT = 1;
const MAX_ATTACH_CNT = 10;

type BoardFormValues = {
  boardId: string;
  boardName: string;
  description: string;
  sortOrder: number | null;
  useMultilang: YN;
  useCategory: YN;
  usePeriod: YN;
  useAttach: YN;
  attachMaxCnt: number | null;
};

type BoardFormField =
  | 'boardId'
  | 'boardName'
  | 'sortOrder'
  | 'attachMaxCnt'
  | 'categories';
type BoardFormErrors = Partial<Record<BoardFormField, string>>;

function computeDefaultBoardSortOrder(boards: readonly NwdBoard[]): number {
  const maxOrder = boards.reduce((max, b) => Math.max(max, b.SORT_ORDER), 0);
  return Math.min(MAX_SORT_ORDER, maxOrder + 1);
}

function buildInitialValues(
  board: NwdBoard | null,
  defaultSortOrder: number
): BoardFormValues {
  if (!board) {
    return {
      boardId: '',
      boardName: '',
      description: '',
      sortOrder: defaultSortOrder,
      useMultilang: 'n',
      useCategory: 'n',
      usePeriod: 'n',
      useAttach: 'n',
      attachMaxCnt: 5,
    };
  }
  return {
    boardId: board.BOARD_ID,
    boardName: board.BOARD_NAME,
    description: board.DESCRIPTION ?? '',
    sortOrder: board.SORT_ORDER,
    useMultilang: board.USE_MULTILANG_YN,
    useCategory: board.USE_CATEGORY_YN,
    usePeriod: board.USE_PERIOD_YN,
    useAttach: board.USE_ATTACH_YN,
    attachMaxCnt: board.ATTACH_MAX_CNT,
  };
}

function toCategoryDrafts(rows: readonly NwdBoardCategory[]): CategoryDraft[] {
  return [...rows]
    .sort((a, b) => {
      if (a.SORT_ORDER !== b.SORT_ORDER) return a.SORT_ORDER - b.SORT_ORDER;
      return a.CATEGORY_ID.localeCompare(b.CATEGORY_ID);
    })
    .map((c) => ({
      localKey: c.CATEGORY_ID,
      CATEGORY_ID: c.CATEGORY_ID,
      CATEGORY_NAME_KR: c.CATEGORY_NAME_KR,
      CATEGORY_NAME_EN: c.CATEGORY_NAME_EN,
      CATEGORY_NAME_JP: c.CATEGORY_NAME_JP,
      CATEGORY_NAME_CN: c.CATEGORY_NAME_CN,
      CATEGORY_NAME_ZH: c.CATEGORY_NAME_ZH,
      SORT_ORDER: c.SORT_ORDER,
      USEYN: c.USEYN,
    }));
}

function isSameValues(a: BoardFormValues, b: BoardFormValues): boolean {
  return (
    a.boardId === b.boardId &&
    a.boardName === b.boardName &&
    a.description === b.description &&
    a.sortOrder === b.sortOrder &&
    a.useMultilang === b.useMultilang &&
    a.useCategory === b.useCategory &&
    a.usePeriod === b.usePeriod &&
    a.useAttach === b.useAttach &&
    a.attachMaxCnt === b.attachMaxCnt
  );
}

function isSameCategories(a: readonly CategoryDraft[], b: readonly CategoryDraft[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      x.localKey !== y.localKey ||
      x.CATEGORY_ID !== y.CATEGORY_ID ||
      x.CATEGORY_NAME_KR !== y.CATEGORY_NAME_KR ||
      x.CATEGORY_NAME_EN !== y.CATEGORY_NAME_EN ||
      x.CATEGORY_NAME_JP !== y.CATEGORY_NAME_JP ||
      x.CATEGORY_NAME_CN !== y.CATEGORY_NAME_CN ||
      x.CATEGORY_NAME_ZH !== y.CATEGORY_NAME_ZH ||
      x.SORT_ORDER !== y.SORT_ORDER ||
      x.USEYN !== y.USEYN
    ) {
      return false;
    }
  }
  return true;
}

function sortDrafts(drafts: readonly CategoryDraft[]): CategoryDraft[] {
  return [...drafts].sort((a, b) => {
    if (a.SORT_ORDER !== b.SORT_ORDER) return a.SORT_ORDER - b.SORT_ORDER;
    return a.localKey.localeCompare(b.localKey);
  });
}

function makeIntKeyDownHandler(maxDigits: number) {
  return (e: React.KeyboardEvent<HTMLInputElement>) => {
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
    if (nextStr.startsWith('0') || nextStr.length > maxDigits) {
      e.preventDefault();
    }
  };
}

export type BoardFormProps = {
  mode: 'create' | 'edit';
  boardId: string | null;
  showCreatedNotice?: boolean;
  onBackToList: () => void;
  onCreated: (newBoardId: string) => void;
};

/**
 * BRD-02 게시판 등록·수정 (기획서 6.18절, brd.html BRD-02)
 */
export function BoardForm({
  mode,
  boardId,
  showCreatedNotice = false,
  onBackToList,
  onCreated,
}: BoardFormProps) {
  const perm = usePerm();
  const boards = useDb((s) => s.tables.NWD_BOARD);
  const allCategories = useDb((s) => s.tables.NWD_BOARD_CATEGORY);
  const allPosts = useDb((s) => s.tables.NWD_BOARD_POST);
  const allAttaches = useDb((s) => s.tables.NWD_BOARD_ATTACH);

  const targetBoard = useMemo(
    () => (mode === 'edit' && boardId ? boards.find((b) => b.BOARD_ID === boardId) ?? null : null),
    [mode, boardId, boards]
  );

  const [values, setValues] = useState<BoardFormValues>(() => {
    const initialBoard =
      mode === 'edit' && boardId
        ? useDb.getState().tables.NWD_BOARD.find((b) => b.BOARD_ID === boardId) ?? null
        : null;
    const defaultSort = computeDefaultBoardSortOrder(useDb.getState().tables.NWD_BOARD);
    return buildInitialValues(initialBoard, defaultSort);
  });

  const [savedSnapshot, setSavedSnapshot] = useState<BoardFormValues>(() => values);

  const [categories, setCategories] = useState<CategoryDraft[]>(() => {
    if (mode !== 'edit' || !boardId) return [];
    const existing = useDb
      .getState()
      .tables.NWD_BOARD_CATEGORY.filter((c) => c.BOARD_ID === boardId);
    return toCategoryDrafts(existing);
  });
  const [savedCategories, setSavedCategories] = useState<CategoryDraft[]>(() => categories);

  const [errors, setErrors] = useState<BoardFormErrors>({});
  const saveState = useSaveState();

  const [catModal, setCatModal] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    target: CategoryDraft | null;
  }>({ open: false, mode: 'create', target: null });

  const boardIdInputId = useId();
  const boardNameInputId = useId();
  const descInputId = useId();
  const sortOrderInputId = useId();
  const attachMaxInputId = useId();

  const boardIdRef = useRef<InputRef>(null);
  const boardNameRef = useRef<InputRef>(null);
  const sortOrderRef = useRef<InputNumberRef>(null);
  const attachMaxRef = useRef<InputNumberRef>(null);
  const catSectionRef = useRef<HTMLDivElement>(null);

  const isDeleted = mode === 'edit' && targetBoard?.USEYN === 'n';
  const canEdit = perm.update && !isDeleted;

  const isDirty =
    canEdit &&
    (!isSameValues(values, savedSnapshot) || !isSameCategories(categories, savedCategories));
  useUnsavedGuard(isDirty);

  // 삭제된 게시판 복구 시 같은 이름의 사용 중 게시판 존재 여부
  const restoreNameConflict = useMemo(() => {
    if (!isDeleted || !targetBoard) return false;
    const targetName = targetBoard.BOARD_NAME.trim();
    return boards.some(
      (b) =>
        b.USEYN === 'y' &&
        b.BOARD_ID !== targetBoard.BOARD_ID &&
        b.BOARD_NAME.trim() === targetName
    );
  }, [isDeleted, targetBoard, boards]);

  // 분류별 게시글 수 (해당 게시판 전체 게시글 기준, brd.html 와이어프레임 기준)
  const categoryPostCountMap = useMemo(() => {
    const map = new Map<string, number>();
    const activeBoardId = mode === 'edit' ? boardId : null;
    if (!activeBoardId) return map;
    for (const post of allPosts) {
      if (post.BOARD_ID !== activeBoardId || !post.CATEGORY_ID) continue;
      map.set(post.CATEGORY_ID, (map.get(post.CATEGORY_ID) ?? 0) + 1);
    }
    return map;
  }, [mode, boardId, allPosts]);

  const sortedCategories = useMemo(() => sortDrafts(categories), [categories]);

  const updateField = <K extends keyof BoardFormValues>(
    field: K,
    nextValue: BoardFormValues[K]
  ) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    setErrors((prev) => {
      const next = { ...prev };
      let changed = false;
      if (field === 'boardId' && next.boardId) {
        delete next.boardId;
        changed = true;
      }
      if (field === 'boardName' && next.boardName) {
        delete next.boardName;
        changed = true;
      }
      if (field === 'sortOrder' && next.sortOrder) {
        delete next.sortOrder;
        changed = true;
      }
      if ((field === 'attachMaxCnt' || field === 'useAttach') && next.attachMaxCnt) {
        delete next.attachMaxCnt;
        changed = true;
      }
      if (field === 'useCategory' && next.categories) {
        delete next.categories;
        changed = true;
      }
      return changed ? next : prev;
    });
    saveState.reset();
  };

  const handleCategoryConfirm = (draft: CategoryDraft) => {
    setCategories((prev) => {
      const exists = prev.some((c) => c.localKey === draft.localKey);
      const nextList = exists
        ? prev.map((c) => (c.localKey === draft.localKey ? draft : c))
        : [...prev, draft];
      return sortDrafts(nextList);
    });
    setErrors((prev) => {
      if (!prev.categories) return prev;
      const next = { ...prev };
      delete next.categories;
      return next;
    });
    saveState.reset();
  };

  const focusFirstError = (nextErrors: BoardFormErrors) => {
    if (nextErrors.boardId) {
      boardIdRef.current?.focus();
      boardIdRef.current?.input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (nextErrors.boardName) {
      boardNameRef.current?.focus();
      boardNameRef.current?.input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (nextErrors.sortOrder) {
      sortOrderRef.current?.focus();
      (sortOrderRef.current?.nativeElement ?? sortOrderRef.current)?.scrollIntoView?.({
        behavior: 'smooth',
        block: 'center',
      });
    } else if (nextErrors.attachMaxCnt) {
      attachMaxRef.current?.focus();
      (attachMaxRef.current?.nativeElement ?? attachMaxRef.current)?.scrollIntoView?.({
        behavior: 'smooth',
        block: 'center',
      });
    } else if (nextErrors.categories) {
      catSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const persistBoardAndCategories = () => {
    const db = useDb.getState();
    const trimmedId = values.boardId.trim();
    const targetBoardId = mode === 'create' ? trimmedId : (boardId ?? trimmedId);
    const trimmedName = values.boardName.trim();
    const trimmedDesc = values.description.trim();
    const finalAttachMax =
      values.useAttach === 'y'
        ? (values.attachMaxCnt as number)
        : (targetBoard?.ATTACH_MAX_CNT ?? values.attachMaxCnt ?? 5);

    if (mode === 'create') {
      db.insert('NWD_BOARD', {
        BOARD_ID: targetBoardId,
        BOARD_NAME: trimmedName,
        DESCRIPTION: trimmedDesc || null,
        SORT_ORDER: values.sortOrder as number,
        USE_MULTILANG_YN: values.useMultilang,
        USE_CATEGORY_YN: values.useCategory,
        USE_PERIOD_YN: values.usePeriod,
        USE_ATTACH_YN: values.useAttach,
        ATTACH_MAX_CNT: finalAttachMax,
        USEYN: 'y',
      });
    } else {
      db.update('NWD_BOARD', targetBoardId, {
        BOARD_NAME: trimmedName,
        DESCRIPTION: trimmedDesc || null,
        SORT_ORDER: values.sortOrder as number,
        USE_MULTILANG_YN: values.useMultilang,
        USE_CATEGORY_YN: values.useCategory,
        USE_PERIOD_YN: values.usePeriod,
        USE_ATTACH_YN: values.useAttach,
        ATTACH_MAX_CNT: finalAttachMax,
      });
    }

    // 분류 추가·수정 저장 (새 분류 CATEGORY_ID nextId('BCT', 6))
    const persistedDrafts: CategoryDraft[] = [];
    for (const draft of sortDrafts(categories)) {
      if (draft.CATEGORY_ID === null) {
        const newCatId = db.nextId('BCT', 6);
        db.insert('NWD_BOARD_CATEGORY', {
          CATEGORY_ID: newCatId,
          BOARD_ID: targetBoardId,
          CATEGORY_NAME_KR: draft.CATEGORY_NAME_KR,
          CATEGORY_NAME_EN: draft.CATEGORY_NAME_EN,
          CATEGORY_NAME_JP: draft.CATEGORY_NAME_JP,
          CATEGORY_NAME_CN: draft.CATEGORY_NAME_CN,
          CATEGORY_NAME_ZH: draft.CATEGORY_NAME_ZH,
          SORT_ORDER: draft.SORT_ORDER,
          USEYN: draft.USEYN,
        });
        persistedDrafts.push({
          ...draft,
          localKey: newCatId,
          CATEGORY_ID: newCatId,
        });
      } else {
        db.update('NWD_BOARD_CATEGORY', draft.CATEGORY_ID, {
          CATEGORY_NAME_KR: draft.CATEGORY_NAME_KR,
          CATEGORY_NAME_EN: draft.CATEGORY_NAME_EN,
          CATEGORY_NAME_JP: draft.CATEGORY_NAME_JP,
          CATEGORY_NAME_CN: draft.CATEGORY_NAME_CN,
          CATEGORY_NAME_ZH: draft.CATEGORY_NAME_ZH,
          SORT_ORDER: draft.SORT_ORDER,
          USEYN: draft.USEYN,
        });
        persistedDrafts.push(draft);
      }
    }

    const sortedPersisted = sortDrafts(persistedDrafts);
    const nextSavedValues: BoardFormValues = {
      boardId: targetBoardId,
      boardName: trimmedName,
      description: trimmedDesc,
      sortOrder: values.sortOrder,
      useMultilang: values.useMultilang,
      useCategory: values.useCategory,
      usePeriod: values.usePeriod,
      useAttach: values.useAttach,
      attachMaxCnt: finalAttachMax,
    };

    setErrors({});
    setValues(nextSavedValues);
    setSavedSnapshot(nextSavedValues);
    setCategories(sortedPersisted);
    setSavedCategories(sortedPersisted);
    saveState.setSaved();
    getMessageApi().success('게시판을 저장했습니다.');

    if (mode === 'create') {
      onCreated(targetBoardId);
    }
  };

  const handleSave = () => {
    if (!canEdit) return;

    const nextErrors: BoardFormErrors = {};
    const rawId = values.boardId;
    const trimmedName = values.boardName.trim();

    // 1. 게시판 ID (신규 필수)
    if (mode === 'create') {
      if (!rawId.trim()) {
        nextErrors.boardId = requiredMsg('게시판 ID', 'input');
      } else if (!BOARD_ID_REGEX.test(rawId)) {
        nextErrors.boardId =
          '게시판 ID는 영문 소문자로 시작하는 영문 소문자·숫자 2~20자로 입력하세요.';
      } else if (boards.some((b) => b.BOARD_ID === rawId)) {
        nextErrors.boardId = dupMsg('게시판 ID');
      }
    }

    // 2. 게시판명 (필수, 20자 이내, 사용 중 게시판끼리 중복 불가)
    if (!trimmedName) {
      nextErrors.boardName = requiredMsg('게시판명', 'input');
    } else if (trimmedName.length > MAX_BOARD_NAME_LEN) {
      nextErrors.boardName = `게시판명은 ${MAX_BOARD_NAME_LEN}자 이내로 입력하세요.`;
    } else {
      const dupName = boards.some(
        (b) =>
          b.USEYN === 'y' &&
          (mode === 'create' || b.BOARD_ID !== boardId) &&
          b.BOARD_NAME.trim() === trimmedName
      );
      if (dupName) {
        nextErrors.boardName = '같은 이름의 게시판이 있습니다.';
      }
    }

    // 3. 메뉴 순서 (1~999 정수)
    if (values.sortOrder == null) {
      nextErrors.sortOrder = requiredMsg('메뉴 순서', 'input');
    } else if (
      !Number.isInteger(values.sortOrder) ||
      values.sortOrder < MIN_SORT_ORDER ||
      values.sortOrder > MAX_SORT_ORDER
    ) {
      nextErrors.sortOrder = '메뉴 순서는 1~999 정수로 입력하세요.';
    }

    // 4. 첨부 허용 개수 (④ Y일 때 필수, 1~10 정수)
    if (values.useAttach === 'y') {
      if (values.attachMaxCnt == null) {
        nextErrors.attachMaxCnt = requiredMsg('첨부 허용 개수', 'input');
      } else if (
        !Number.isInteger(values.attachMaxCnt) ||
        values.attachMaxCnt < MIN_ATTACH_CNT ||
        values.attachMaxCnt > MAX_ATTACH_CNT
      ) {
        nextErrors.attachMaxCnt = '첨부 허용 개수는 1~10 정수로 입력하세요.';
      }
    }

    // 5. 분류 목록 (② Y일 때 사용 중 분류 1개 이상)
    if (values.useCategory === 'y') {
      const activeCats = categories.filter((c) => c.USEYN === 'y');
      if (activeCats.length === 0) {
        nextErrors.categories = '분류를 1개 이상 추가하세요.';
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      saveState.setInvalid();
      focusFirstError(nextErrors);
      return;
    }

    // 설정 끄기 확인 (수정 모드에서 저장된 값이 Y인 설정을 N으로 바꿀 때)
    if (mode === 'edit' && targetBoard) {
      const boardPosts = allPosts.filter((p) => p.BOARD_ID === targetBoard.BOARD_ID);
      const activeAttachPostIds = new Set<string>();
      for (const att of allAttaches) {
        if (att.USEYN === 'y') activeAttachPostIds.add(att.POSTID);
      }

      const turningOffSummary: string[] = [];

      if (targetBoard.USE_MULTILANG_YN === 'y' && values.useMultilang === 'n') {
        const cnt = boardPosts.filter(
          (p) =>
            Boolean(p.TITLE_EN?.trim()) ||
            Boolean(p.TITLE_JP?.trim()) ||
            Boolean(p.TITLE_CN?.trim()) ||
            Boolean(p.TITLE_ZH?.trim())
        ).length;
        if (cnt > 0) turningOffSummary.push(`다국어 ${fmtNumber(cnt)}건`);
      }

      if (targetBoard.USE_CATEGORY_YN === 'y' && values.useCategory === 'n') {
        const cnt = boardPosts.filter(
          (p) => Boolean(p.CATEGORY_ID) || p.PIN_YN === 'y'
        ).length;
        if (cnt > 0) turningOffSummary.push(`분류·상단 고정 ${fmtNumber(cnt)}건`);
      }

      if (targetBoard.USE_PERIOD_YN === 'y' && values.usePeriod === 'n') {
        const cnt = boardPosts.filter(
          (p) => Boolean(p.POST_STDT) || Boolean(p.POST_FNDT)
        ).length;
        if (cnt > 0) turningOffSummary.push(`게시 기간 ${fmtNumber(cnt)}건`);
      }

      if (targetBoard.USE_ATTACH_YN === 'y' && values.useAttach === 'n') {
        const cnt = boardPosts.filter(
          (p) => Boolean(p.THUMBNAIL) || activeAttachPostIds.has(p.POSTID)
        ).length;
        if (cnt > 0) turningOffSummary.push(`첨부 ${fmtNumber(cnt)}건`);
      }

      if (turningOffSummary.length > 0) {
        getModalApi().confirm({
          title: null,
          icon: null,
          content: `끄는 설정을 쓰는 게시글이 있습니다(${turningOffSummary.join(', ')}). 저장된 값은 지우지 않고 화면과 앱에서만 쓰지 않습니다. 저장할까요?`,
          cancelText: '취소',
          okText: '확인',
          centered: true,
          onOk: () => {
            persistBoardAndCategories();
          },
        });
        return;
      }
    }

    persistBoardAndCategories();
  };

  const handleDelete = () => {
    if (!canEdit || mode !== 'edit' || !targetBoard) return;

    getModalApi().confirm({
      title: null,
      icon: null,
      content: `게시판을 삭제할까요? 나우다 관리의 '${targetBoard.BOARD_NAME}' 메뉴가 모든 관리자에게서 사라집니다. 게시글과 권한 설정은 지우지 않아 [복구]하면 그대로 돌아옵니다.`,
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: () => {
        useDb.getState().update('NWD_BOARD', targetBoard.BOARD_ID, { USEYN: 'n' });
        getMessageApi().success('게시판을 삭제했습니다.');
        onBackToList();
      },
    });
  };

  const handleRestore = () => {
    if (!perm.update || !isDeleted || !targetBoard || restoreNameConflict) return;
    useDb.getState().update('NWD_BOARD', targetBoard.BOARD_ID, { USEYN: 'y' });
    const latestBoard = useDb
      .getState()
      .tables.NWD_BOARD.find((b) => b.BOARD_ID === targetBoard.BOARD_ID);
    const latestCats = toCategoryDrafts(
      allCategories.filter((c) => c.BOARD_ID === targetBoard.BOARD_ID)
    );
    if (latestBoard) {
      const nextVals = buildInitialValues(latestBoard, latestBoard.SORT_ORDER);
      setValues(nextVals);
      setSavedSnapshot(nextVals);
    }
    setCategories(latestCats);
    setSavedCategories(latestCats);
    setErrors({});
    saveState.reset();
    getMessageApi().success('게시판을 복구했습니다.');
  };

  const handleCancel = async () => {
    if (isDirty) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    onBackToList();
  };

  const categoryColumns: ColumnsType<CategoryDraft> = useMemo(() => {
    const cols: ColumnsType<CategoryDraft> = [
      {
        title: '정렬순서',
        dataIndex: 'SORT_ORDER',
        key: 'SORT_ORDER',
        width: 90,
        align: 'center',
        render: (val: number) => fmtNumber(val),
      },
      {
        title: '분류명(국문)',
        dataIndex: 'CATEGORY_NAME_KR',
        key: 'CATEGORY_NAME_KR',
        align: 'left',
      },
    ];

    if (values.useMultilang === 'y') {
      cols.push({
        title: '외국어 분류명',
        key: 'foreignLangs',
        width: 210,
        align: 'center',
        render: (_val: unknown, record: CategoryDraft) => boardCategoryLangs(record),
      });
    }

    cols.push(
      {
        title: '게시글 수',
        key: 'postCount',
        width: 96,
        align: 'right',
        render: (_val: unknown, record: CategoryDraft) =>
          fmtNumber(
            record.CATEGORY_ID ? (categoryPostCountMap.get(record.CATEGORY_ID) ?? 0) : 0
          ),
      },
      {
        title: '사용여부',
        dataIndex: 'USEYN',
        key: 'USEYN',
        width: 84,
        align: 'center',
        render: (val: string) => <YnTag value={val} />,
      }
    );

    if (canEdit) {
      cols.push({
        title: '수정',
        key: 'actions',
        width: 80,
        align: 'center',
        render: (_val: unknown, record: CategoryDraft) => (
          <Button
            size="small"
            onClick={() =>
              setCatModal({ open: true, mode: 'edit', target: record })
            }
          >
            수정
          </Button>
        ),
      });
    }

    return cols;
  }, [values.useMultilang, categoryPostCountMap, canEdit]);

  const panelTitle = mode === 'create' ? '게시판 등록' : '게시판 수정';
  const menuIdPreview = values.boardId.trim()
    ? `brd_${values.boardId.trim()}`
    : 'brd_{입력값}';

  const footerLeft =
    mode === 'edit' && canEdit ? (
      <Button danger onClick={handleDelete}>
        삭제
      </Button>
    ) : null;

  return (
    <PagePanel title={panelTitle}>
      {showCreatedNotice && !isDeleted && (
        <Alert
          type="info"
          showIcon
          className="brd-top-alert"
          message="새 게시판 메뉴는 최고관리자만 볼 수 있습니다. 권한 관리에서 화면 권한을 주세요."
        />
      )}

      {isDeleted && (
        <div className="sys-deleted-banner">
          <span className="sys-deleted-text">삭제된 게시판입니다.</span>
          {perm.update && (
            <div className="sys-deleted-actions">
              <Button
                size="small"
                disabled={restoreNameConflict}
                onClick={handleRestore}
              >
                복구
              </Button>
              {restoreNameConflict && (
                <span className="sys-form-protect-note">
                  같은 이름의 게시판이 있습니다.
                </span>
              )}
            </div>
          )}
        </div>
      )}

      <Form component="div" disabled={!canEdit} className="sys-antd-form">
        {/* 기본 영역 */}
        <div className="brd-section-card">
          <div className="brd-section-title">기본</div>
          <div className="sys-form-table">
            {/* 게시판 ID */}
            <div className="sys-form-row">
              <div className={`sys-form-th${mode === 'create' ? ' is-required' : ''}`}>
                <label htmlFor={boardIdInputId}>게시판 ID</label>
              </div>
              <div className="sys-form-td">
                <div className="sys-form-field">
                  <Input
                    ref={boardIdRef}
                    id={boardIdInputId}
                    value={values.boardId}
                    disabled={!canEdit || mode === 'edit'}
                    readOnly={mode === 'edit'}
                    status={errors.boardId ? 'error' : undefined}
                    onChange={(e) => updateField('boardId', e.target.value)}
                    placeholder={
                      mode === 'create' ? '영문 소문자·숫자 2~20자' : undefined
                    }
                    autoComplete="off"
                    className={`sys-input-md${mode === 'edit' ? ' mono-text' : ''}`}
                  />
                  <div className="sys-form-help">
                    메뉴 ID <span className="mono-text">{menuIdPreview}</span> · 만든 뒤 바꿀 수 없습니다.
                  </div>
                  {errors.boardId && (
                    <div className="sys-form-error" role="alert">
                      {errors.boardId}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 게시판명 */}
            <div className="sys-form-row">
              <div className="sys-form-th is-required">
                <label htmlFor={boardNameInputId}>게시판명</label>
              </div>
              <div className="sys-form-td">
                <div className="sys-form-field">
                  <Input
                    ref={boardNameRef}
                    id={boardNameInputId}
                    value={values.boardName}
                    maxLength={MAX_BOARD_NAME_LEN}
                    showCount
                    status={errors.boardName ? 'error' : undefined}
                    onChange={(e) =>
                      updateField('boardName', e.target.value.slice(0, MAX_BOARD_NAME_LEN))
                    }
                    className="sys-input-md"
                  />
                  {errors.boardName && (
                    <div className="sys-form-error" role="alert">
                      {errors.boardName}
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
                    value={values.description}
                    maxLength={MAX_DESC_LEN}
                    showCount
                    onChange={(e) =>
                      updateField('description', e.target.value.slice(0, MAX_DESC_LEN))
                    }
                    className="sys-input-xl"
                  />
                </div>
              </div>
            </div>

            {/* 메뉴 순서 */}
            <div className="sys-form-row">
              <div className="sys-form-th is-required">
                <label htmlFor={sortOrderInputId}>메뉴 순서</label>
              </div>
              <div className="sys-form-td">
                <div className="sys-form-field">
                  <InputNumber<number>
                    ref={sortOrderRef}
                    id={sortOrderInputId}
                    min={MIN_SORT_ORDER}
                    max={MAX_SORT_ORDER}
                    maxLength={3}
                    step={1}
                    precision={0}
                    changeOnWheel={false}
                    value={values.sortOrder}
                    status={errors.sortOrder ? 'error' : undefined}
                    onKeyDown={makeIntKeyDownHandler(3)}
                    onChange={(val) => updateField('sortOrder', val)}
                    style={{ width: 120 }}
                  />
                  {errors.sortOrder && (
                    <div className="sys-form-error" role="alert">
                      {errors.sortOrder}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 설정 영역 */}
        <div className="brd-section-card">
          <div className="brd-section-title">설정</div>
          <div className="sys-form-table">
            {/* ① 다국어 사용 */}
            <div className="sys-form-row">
              <div className="sys-form-th is-required">① 다국어 사용</div>
              <div className="sys-form-td">
                <div className="sys-form-field">
                  <YnRadio
                    aria-label="다국어 사용"
                    value={values.useMultilang}
                    onChange={(val) => updateField('useMultilang', val)}
                    disabled={!canEdit}
                  />
                  <div className="sys-form-help">
                    Y면 게시글을 5개 언어 탭으로 입력하고 언어별로 노출합니다(국문 필수, 자동 번역 모의). N이면 국문만 입력합니다.
                  </div>
                </div>
              </div>
            </div>

            {/* ② 분류·상단 고정 */}
            <div className="sys-form-row">
              <div className="sys-form-th is-required">② 분류·상단 고정</div>
              <div className="sys-form-td">
                <div className="sys-form-field">
                  <YnRadio
                    aria-label="분류·상단 고정"
                    value={values.useCategory}
                    onChange={(val) => updateField('useCategory', val)}
                    disabled={!canEdit}
                  />
                  <div className="sys-form-help">
                    Y면 게시글에 분류를 고르고 중요 글을 목록 맨 위에 고정합니다.
                  </div>
                </div>
              </div>
            </div>

            {/* ③ 게시 기간·예약 */}
            <div className="sys-form-row">
              <div className="sys-form-th is-required">③ 게시 기간·예약</div>
              <div className="sys-form-td">
                <div className="sys-form-field">
                  <YnRadio
                    aria-label="게시 기간·예약"
                    value={values.usePeriod}
                    onChange={(val) => updateField('usePeriod', val)}
                    disabled={!canEdit}
                  />
                  <div className="sys-form-help">
                    Y면 게시 시작·종료 일시를 정해 그 기간에만 앱에 보입니다. 시작 일시를 앞으로 정하면 예약 게시가 됩니다.
                  </div>
                </div>
              </div>
            </div>

            {/* ④ 첨부파일·대표 이미지 */}
            <div className="sys-form-row">
              <div className="sys-form-th is-required">④ 첨부파일·대표 이미지</div>
              <div className="sys-form-td">
                <div className="sys-form-field">
                  <YnRadio
                    aria-label="첨부파일·대표 이미지"
                    value={values.useAttach}
                    onChange={(val) => updateField('useAttach', val)}
                    disabled={!canEdit}
                  />
                  <div className="sys-form-help">
                    Y면 게시글에 첨부파일과 목록용 대표 이미지를 올립니다.
                  </div>
                </div>
              </div>
            </div>

            {/* 첨부 허용 개수 (④ Y일 때만) */}
            {values.useAttach === 'y' && (
              <div className="sys-form-row">
                <div className="sys-form-th is-required">
                  <label htmlFor={attachMaxInputId}>첨부 허용 개수</label>
                </div>
                <div className="sys-form-td">
                  <div className="sys-form-field">
                    <div className="sys-form-inline">
                      <InputNumber<number>
                        ref={attachMaxRef}
                        id={attachMaxInputId}
                        min={MIN_ATTACH_CNT}
                        max={MAX_ATTACH_CNT}
                        maxLength={2}
                        step={1}
                        precision={0}
                        changeOnWheel={false}
                        value={values.attachMaxCnt}
                        status={errors.attachMaxCnt ? 'error' : undefined}
                        onKeyDown={makeIntKeyDownHandler(2)}
                        onChange={(val) => updateField('attachMaxCnt', val)}
                        style={{ width: 100 }}
                      />
                      <span>개</span>
                    </div>
                    {errors.attachMaxCnt && (
                      <div className="sys-form-error" role="alert">
                        {errors.attachMaxCnt}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 분류 목록 (② Y일 때만) */}
        {values.useCategory === 'y' && (
          <div className="brd-section-card" ref={catSectionRef}>
            <div className="brd-section-header">
              <span className="brd-section-title">분류 목록</span>
              {canEdit && (
                <Button
                  size="small"
                  onClick={() =>
                    setCatModal({ open: true, mode: 'create', target: null })
                  }
                >
                  분류 추가
                </Button>
              )}
            </div>
            <Table<CategoryDraft>
              rowKey="localKey"
              size="small"
              bordered
              pagination={false}
              columns={categoryColumns}
              dataSource={sortedCategories}
              locale={{
                emptyText: (
                  <div className="data-table-empty">표시할 데이터가 없습니다.</div>
                ),
              }}
            />
            {errors.categories && (
              <div className="sys-form-error brd-cat-error" role="alert">
                {errors.categories}
              </div>
            )}
          </div>
        )}
      </Form>

      <FormFooter left={footerLeft}>
        <Button onClick={() => void handleCancel()}>취소</Button>
        {canEdit && <SaveButton state={saveState.state} onClick={handleSave} />}
      </FormFooter>

      <CategoryModal
        open={catModal.open}
        mode={catModal.mode}
        useMultilang={values.useMultilang === 'y'}
        category={catModal.target}
        existingCategories={categories}
        onClose={() => setCatModal((prev) => ({ ...prev, open: false }))}
        onConfirm={handleCategoryConfirm}
      />
    </PagePanel>
  );
}
