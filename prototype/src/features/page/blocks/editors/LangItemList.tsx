import {
  DownOutlined,
  PlusOutlined,
  RightOutlined,
} from '@ant-design/icons';
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Button, Tabs, Tag } from 'antd';
import dayjs from 'dayjs';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getModalApi } from '../../../../app/unsaved';
import {
  normalizeLangItems,
  type LangItems,
} from '../../../../data/pageSchema';
import type { LangCd, YMD } from '../../../../data/types';
import { LANGS, type LangInfo } from '../../../../lib/langs';
import {
  formatLangItemPeriod,
  getLangItemStatus,
  LANG_ITEM_STATUS_META,
  summarizeLangItems,
  type LangItemBase,
  type SectionFieldError,
} from '../defs';
import { SectionTabActiveContext } from '../fields';

export const UNPUBLISHED_LANG_NOTICE_MSG =
  '게시 언어가 아니어서 사용자 페이지에 쓰이지 않습니다.';

export type LangItemListProps<T extends LangItemBase> = {
  langItems: LangItems<T>;
  publishLangs: readonly LangCd[];
  activeLang: LangCd;
  onActiveLangChange: (lang: LangCd) => void;
  disabled?: boolean;
  /** 한 언어당 최대 항목 수 (배너 20, 테마여행 30) */
  max: number;
  /** true면 기간이 비어 있을 때 '기간 없음'(빨강), false면 '상시'(초록) */
  requirePeriod: boolean;
  /** 항목 상자 머리 번호 접두사 ('배너' | '테마') */
  itemPrefix: string;
  /** 숨김·보이기·삭제 aria-label 대상 ('배너' | '테마여행') */
  actionSubject: string;
  /** 기간이 비어 있을 때 머리에 보일 문구 ('기간 없음' | '상시') */
  emptyPeriodLabel: string;
  /** 목록 아래 추가 버튼 글자 ('배너 추가' | '테마여행 추가') */
  addButtonLabel: string;
  /** 0건일 때 점선 안내 문구 */
  emptyMessage: string;
  /** [삭제] 확인 창 문구 */
  deleteConfirmMessage: string;
  /** 항목 상자 머리에 보일 제목 (비면 '(제목 없음)') */
  getTitle: (item: T) => string;
  /** 펼친 항목 상자 안 입력란 렌더링 */
  renderBody: (item: T, index: number, lang: LangCd) => ReactNode;
  /** 언어별 항목 목록 변경 */
  onChange: (next: LangItems<T>) => void;
  /**
   * [추가] 클릭 시 호출:
   * - 새 항목 객체를 돌려주면 현재 언어 목록 끝에 넣고 그 상자만 펼친다(배너).
   * - void를 돌려주면 바깥에서 팝업(예: CMN-P01)을 거쳐 onChange + forceExpand로 처리한다(테마여행).
   */
  onAdd: (lang: LangCd) => T | void;
  /** 오류가 있는 언어 탭 목록(R-07 빨간 점) */
  errorLangs?: readonly LangCd[];
  /** 현재 섹션 오류 목록(항목 상자 빨간 점 표시) */
  sectionErrors?: readonly SectionFieldError[];
  /** 검증 오류 이동 또는 외부 추가 시 특정 항목 상자 펼침 */
  forceExpand?: { itemId: string; nonce: number; exclusive?: boolean } | null;
  /** 오늘 날짜 YYYYMMDD (생략 시 브라우저 오늘 날짜) */
  today?: YMD;
};

type SortableLangItemBoxProps = {
  id: string;
  index: number;
  total: number;
  itemPrefix: string;
  actionSubject: string;
  titleText: string;
  statusLabel: string;
  statusColor: 'default' | 'red' | 'blue' | 'green';
  periodText: string;
  hidden: boolean;
  expanded: boolean;
  hasError: boolean;
  disabled: boolean;
  onToggle: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onToggleHidden: () => void;
  onDelete: () => void;
  children: ReactNode;
};

function SortableLangItemBox({
  id,
  index,
  total,
  itemPrefix,
  actionSubject,
  titleText,
  statusLabel,
  statusColor,
  periodText,
  hidden,
  expanded,
  hasError,
  disabled,
  onToggle,
  onMoveUp,
  onMoveDown,
  onToggleHidden,
  onDelete,
  children,
}: SortableLangItemBoxProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const displayTitle = titleText.trim() || '(제목 없음)';
  const hideAriaLabel = hidden
    ? `${actionSubject} 보이기`
    : `${actionSubject} 숨기기`;
  const deleteAriaLabel = `${actionSubject} 삭제`;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`pge-item-card pge-lang-item-card${isDragging ? ' is-dragging' : ''}${expanded ? ' is-expanded' : ''}${hidden ? ' is-hidden' : ''}`}
    >
      <div className="pge-item-card-head">
        {!disabled && (
          <button
            type="button"
            className="sortable-handle pge-item-handle"
            aria-label="끌어서 순서 변경"
            title="끌어서 순서 변경"
            {...attributes}
            {...listeners}
          >
            ☰
          </button>
        )}

        <button
          type="button"
          className="pge-item-toggle pge-lang-item-toggle"
          aria-expanded={expanded}
          onClick={onToggle}
        >
          <span className="pge-item-caret" aria-hidden="true">
            {expanded ? <DownOutlined /> : <RightOutlined />}
          </span>
          <span className="pge-item-label">
            {itemPrefix} {index + 1}
          </span>
          <span className="pge-item-sep">·</span>
          <span className="pge-item-title" title={displayTitle}>
            {displayTitle}
          </span>
          <Tag
            color={statusColor}
            className="pge-mini-tag pge-lang-item-status-tag"
          >
            {statusLabel}
          </Tag>
          <span className="pge-lang-item-period">{periodText}</span>
          {hasError && (
            <span
              className="pge-error-dot"
              aria-label="오류 있음"
              title="오류 있음"
            />
          )}
        </button>

        {!disabled && (
          <div className="pge-item-actions">
            <Button
              size="small"
              aria-label="위로"
              title="위로"
              disabled={index === 0}
              onClick={onMoveUp}
            >
              ↑
            </Button>
            <Button
              size="small"
              aria-label="아래로"
              title="아래로"
              disabled={index === total - 1}
              onClick={onMoveDown}
            >
              ↓
            </Button>
            <Button
              size="small"
              aria-label={hideAriaLabel}
              title={hideAriaLabel}
              onClick={onToggleHidden}
            >
              {hidden ? '보이기' : '숨김'}
            </Button>
            <Button
              size="small"
              aria-label={deleteAriaLabel}
              title={deleteAriaLabel}
              onClick={onDelete}
            >
              삭제
            </Button>
          </div>
        )}
      </div>

      {expanded && <div className="pge-item-card-body">{children}</div>}
    </div>
  );
}

type LangItemPaneProps<T extends LangItemBase> = {
  langInfo: LangInfo;
  isActiveTab: boolean;
  isPublishLang: boolean;
  items: T[];
  disabled: boolean;
  max: number;
  requirePeriod: boolean;
  itemPrefix: string;
  actionSubject: string;
  emptyPeriodLabel: string;
  addButtonLabel: string;
  emptyMessage: string;
  today: YMD;
  expandedIds: Readonly<Record<string, boolean>>;
  errorItemIds: ReadonlySet<string>;
  getTitle: (item: T) => string;
  renderBody: (item: T, index: number, lang: LangCd) => ReactNode;
  onToggleExpand: (id: string) => void;
  onReorder: (nextItems: T[]) => void;
  onToggleHidden: (id: string) => void;
  onRequestDelete: (id: string) => void;
  onClickAdd: () => void;
};

function LangItemPane<T extends LangItemBase>({
  langInfo,
  isActiveTab,
  isPublishLang,
  items,
  disabled,
  max,
  requirePeriod,
  itemPrefix,
  actionSubject,
  emptyPeriodLabel,
  addButtonLabel,
  emptyMessage,
  today,
  expandedIds,
  errorItemIds,
  getTitle,
  renderBody,
  onToggleExpand,
  onReorder,
  onToggleHidden,
  onRequestDelete,
  onClickAdd,
}: LangItemPaneProps<T>) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const ids = items.map((it) => it.id);
  const atMax = items.length >= max;

  const summary = useMemo(
    () => summarizeLangItems(items, { requirePeriod, today }),
    [items, requirePeriod, today]
  );

  const handleDragEnd = (event: DragEndEvent) => {
    if (disabled) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = ids.indexOf(String(active.id));
    const newIndex = ids.indexOf(String(over.id));
    if (oldIndex === -1 || newIndex === -1) return;
    onReorder(arrayMove(items, oldIndex, newIndex));
  };

  const handleMove = (from: number, to: number) => {
    if (disabled || to < 0 || to >= items.length) return;
    onReorder(arrayMove(items, from, to));
  };

  return (
    <SectionTabActiveContext.Provider value={isActiveTab}>
      <div className="pge-lang-item-pane">
        {!isPublishLang && (
          <p className="pge-lang-unpub-notice">{UNPUBLISHED_LANG_NOTICE_MSG}</p>
        )}

        {items.length === 0 ? (
          <div className="pge-lang-empty-box">{emptyMessage}</div>
        ) : (
          <>
            <div className="pge-lang-status-summary">
              {langInfo.name} <strong>{summary.total}</strong>건 · 노출 중{' '}
              {summary.active} · 예정 {summary.scheduled} · 종료 {summary.ended}{' '}
              · 숨김 {summary.hidden}
              {requirePeriod ? ` · 기간 없음 ${summary.noPeriod}` : null}
            </div>

            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={ids}
                strategy={verticalListSortingStrategy}
              >
                <div className="pge-item-list">
                  {items.map((item, idx) => {
                    const status = getLangItemStatus(item, {
                      requirePeriod,
                      today,
                    });
                    const statusMeta = LANG_ITEM_STATUS_META[status];
                    const periodText = formatLangItemPeriod(
                      item.startDate,
                      item.endDate,
                      emptyPeriodLabel
                    );

                    return (
                      <SortableLangItemBox
                        key={item.id}
                        id={item.id}
                        index={idx}
                        total={items.length}
                        itemPrefix={itemPrefix}
                        actionSubject={actionSubject}
                        titleText={getTitle(item)}
                        statusLabel={statusMeta.label}
                        statusColor={statusMeta.color}
                        periodText={periodText}
                        hidden={item.hidden}
                        expanded={Boolean(expandedIds[item.id])}
                        hasError={errorItemIds.has(item.id)}
                        disabled={disabled}
                        onToggle={() => onToggleExpand(item.id)}
                        onMoveUp={() => handleMove(idx, idx - 1)}
                        onMoveDown={() => handleMove(idx, idx + 1)}
                        onToggleHidden={() => onToggleHidden(item.id)}
                        onDelete={() => onRequestDelete(item.id)}
                      >
                        {renderBody(item, idx, langInfo.code)}
                      </SortableLangItemBox>
                    );
                  })}
                </div>
              </SortableContext>
            </DndContext>
          </>
        )}

        {!disabled && (
          <div className="pge-item-list-footer">
            <Button
              icon={<PlusOutlined />}
              disabled={atMax}
              onClick={onClickAdd}
            >
              {addButtonLabel}
            </Button>
            {atMax && (
              <span className="pge-item-limit-msg" role="status">
                최대 {max}개까지 넣을 수 있습니다.
              </span>
            )}
          </div>
        )}
      </div>
    </SectionTabActiveContext.Provider>
  );
}

/**
 * [D-45] 언어별 항목 목록 공통 편집 부품 (기획서 6.19 ③-1 · T51 배너 슬라이드 / T52 테마여행 목록 공용)
 * - KO·EN·JP·ZH_CN·ZH_TW 탭 + 건수 + 비게시 언어 표시 + 오류 빨간 점
 * - 상태 요약 줄 + 접는 항목 상자(끌기·↑↓·숨김/보이기·삭제) + [추가] 버튼
 */
export function LangItemList<T extends LangItemBase>({
  langItems,
  publishLangs,
  activeLang,
  onActiveLangChange,
  disabled = false,
  max,
  requirePeriod,
  itemPrefix,
  actionSubject,
  emptyPeriodLabel,
  addButtonLabel,
  emptyMessage,
  deleteConfirmMessage,
  getTitle,
  renderBody,
  onChange,
  onAdd,
  errorLangs,
  sectionErrors,
  forceExpand,
  today: todayProp,
}: LangItemListProps<T>) {
  const normalized = useMemo(() => normalizeLangItems(langItems), [langItems]);
  const today = todayProp ?? dayjs().format('YYYYMMDD');

  // 처음에는 모두 접힘 (단, 마운트 시 검증 오류 이동으로 forceExpand가 있으면 그 항목만 펼침)
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() =>
    forceExpand?.itemId ? { [forceExpand.itemId]: true } : {}
  );

  useEffect(() => {
    if (!forceExpand) return;
    setExpandedIds((prev) =>
      forceExpand.exclusive
        ? { [forceExpand.itemId]: true }
        : { ...prev, [forceExpand.itemId]: true }
    );
  }, [forceExpand]);

  // 확인 창 콜백에서 최신 상태를 참조하기 위한 ref
  const normalizedRef = useRef<LangItems<T>>(normalized);
  normalizedRef.current = normalized;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  const publishLangSet = useMemo(
    () => new Set<LangCd>(['kr', ...publishLangs]),
    [publishLangs]
  );

  const errorLangSet = useMemo(
    () => new Set<LangCd>(errorLangs ?? []),
    [errorLangs]
  );

  const errorItemIdsByLang = useMemo(() => {
    const map: Record<LangCd, Set<string>> = {
      kr: new Set<string>(),
      en: new Set<string>(),
      jp: new Set<string>(),
      cn: new Set<string>(),
      zh: new Set<string>(),
    };
    if (sectionErrors) {
      for (const err of sectionErrors) {
        if (err.itemId && err.lang) {
          map[err.lang].add(err.itemId);
        }
      }
    }
    return map;
  }, [sectionErrors]);

  const updateLangList = (lang: LangCd, nextList: T[]) => {
    onChange({
      ...normalized,
      [lang]: nextList,
    });
  };

  const handleToggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleToggleHidden = (lang: LangCd, id: string) => {
    if (disabled) return;
    const nextList = normalized[lang].map((it) =>
      it.id === id ? { ...it, hidden: !it.hidden } : it
    );
    updateLangList(lang, nextList);
  };

  const handleRequestDelete = (lang: LangCd, id: string) => {
    if (disabled) return;
    getModalApi().confirm({
      title: null,
      icon: null,
      content: deleteConfirmMessage,
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: () => {
        if (disabledRef.current) return;
        const latest = normalizedRef.current;
        const nextList = latest[lang].filter((it) => it.id !== id);
        onChangeRef.current({
          ...latest,
          [lang]: nextList,
        });
        setExpandedIds((prev) => {
          if (!(id in prev)) return prev;
          const copy = { ...prev };
          delete copy[id];
          return copy;
        });
      },
    });
  };

  const handleClickAdd = (lang: LangCd) => {
    if (disabled) return;
    const currentList = normalized[lang];
    if (currentList.length >= max) return;
    const created = onAdd(lang);
    if (created) {
      updateLangList(lang, [...currentList, created]);
      // 새로 추가한 상자만 펼친다 (기획서 6.19 ③-1 · T51)
      setExpandedIds({ [created.id]: true });
    }
  };

  const tabItems = LANGS.map((langInfo) => {
    const list = normalized[langInfo.code];
    const isPublishLang = publishLangSet.has(langInfo.code);
    const hasError = errorLangSet.has(langInfo.code);

    return {
      key: langInfo.code,
      label: (
        <span className="lang-tab-label">
          <span>
            {langInfo.tab} ({list.length})
          </span>
          {!isPublishLang && (
            <span className="pge-lang-tab-unpub">(게시 안 함)</span>
          )}
          {hasError && (
            <span
              className="lang-tab-error-dot"
              aria-label="오류 있음"
              title="오류 있음"
            />
          )}
        </span>
      ),
      children: (
        <div className="lang-tab-body">
          <LangItemPane<T>
            langInfo={langInfo}
            isActiveTab={langInfo.code === activeLang}
            isPublishLang={isPublishLang}
            items={list}
            disabled={disabled}
            max={max}
            requirePeriod={requirePeriod}
            itemPrefix={itemPrefix}
            actionSubject={actionSubject}
            emptyPeriodLabel={emptyPeriodLabel}
            addButtonLabel={addButtonLabel}
            emptyMessage={emptyMessage}
            today={today}
            expandedIds={expandedIds}
            errorItemIds={errorItemIdsByLang[langInfo.code]}
            getTitle={getTitle}
            renderBody={renderBody}
            onToggleExpand={handleToggleExpand}
            onReorder={(nextList) => updateLangList(langInfo.code, nextList)}
            onToggleHidden={(id) => handleToggleHidden(langInfo.code, id)}
            onRequestDelete={(id) => handleRequestDelete(langInfo.code, id)}
            onClickAdd={() => handleClickAdd(langInfo.code)}
          />
        </div>
      ),
    };
  });

  return (
    <div className="pge-lang-item-list-wrap">
      <Tabs
        type="card"
        size="small"
        className="lang-tabs pge-lang-item-tabs"
        activeKey={activeLang}
        onChange={(key) => onActiveLangChange(key as LangCd)}
        items={tabItems}
      />
    </div>
  );
}
