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
import { Button, Checkbox } from 'antd';
import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useId, useState } from 'react';
import { getMessageApi } from '../../../app/unsaved';
import { ByteLimitInput } from '../../../components/ByteLimitInput';
import type { L10n, MoreLink } from '../../../data/pageSchema';
import type { LangCd } from '../../../data/types';

/**
 * 현재 언어 탭 패널이 화면에 보이는 활성 탭인지 전달하는 컨텍스트.
 * 숨은 언어 탭 패널의 오류 문구에는 `role="alert"`를 붙이지 않아 스크린리더 중복 안내를 막는다.
 */
export const SectionTabActiveContext = createContext<boolean>(true);

// ───────── 공통 폼 행 ─────────

/**
 * 양의 정수 InputNumber 키 입력 제한 (CR-33):
 * - 음수·소수·지수·문자와 선행 0, 최대값 초과 입력을 타이핑 단계에서 막는다.
 */
export function makePositiveIntKeyDown(maxValue: number) {
  const maxDigits = String(maxValue).length;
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
      return;
    }
    const nextNum = Number(nextStr);
    if (!Number.isInteger(nextNum) || nextNum > maxValue) {
      e.preventDefault();
    }
  };
}

export type FieldRowProps = {
  label: string;
  htmlFor?: string;
  required?: boolean;
  help?: ReactNode;
  error?: string;
  errorKey?: string;
  children: ReactNode;
};

export function FieldRow({
  label,
  htmlFor,
  required = false,
  help,
  error,
  errorKey,
  children,
}: FieldRowProps) {
  const isTabActive = useContext(SectionTabActiveContext);

  return (
    <div className="sys-form-row">
      <div className={`sys-form-th${required ? ' is-required' : ''}`}>
        {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span>{label}</span>}
      </div>
      <div className="sys-form-td">
        <div className="sys-form-field" data-error-key={errorKey}>
          {children}
          {help && <div className="sys-form-help">{help}</div>}
          {error && (
            <div
              className="sys-form-error"
              role={isTabActive ? 'alert' : undefined}
            >
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ───────── 다국어 한 줄 입력 (L10nInput) ─────────

export type L10nInputProps = {
  label: string;
  value: L10n;
  lang: LangCd;
  onChange: (next: L10n) => void;
  maxBytes: number;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  help?: ReactNode;
  error?: string;
  errorKey?: string;
};

export function L10nInput({
  label,
  value,
  lang,
  onChange,
  maxBytes,
  required = false,
  disabled = false,
  placeholder,
  help,
  error,
  errorKey,
}: L10nInputProps) {
  const inputId = useId();
  const currentVal = value[lang] ?? '';
  const fallbackPlaceholder =
    lang !== 'kr' && !currentVal && value.kr ? value.kr : placeholder;

  return (
    <FieldRow
      label={label}
      htmlFor={inputId}
      required={required}
      help={help}
      error={error}
      errorKey={errorKey}
    >
      <ByteLimitInput
        id={inputId}
        value={currentVal}
        onChange={(str) =>
          onChange({
            ...value,
            [lang]: str === '' ? null : str,
          })
        }
        maxBytes={maxBytes}
        placeholder={fallbackPlaceholder}
        disabled={disabled}
        status={error ? 'error' : undefined}
      />
    </FieldRow>
  );
}

// ───────── 다국어 여러 줄 본문 입력 (L10nTextArea, 서식 없음) ─────────

export type L10nTextAreaProps = L10nInputProps & {
  rows?: number;
};

export function L10nTextArea({
  label,
  value,
  lang,
  onChange,
  maxBytes,
  required = false,
  disabled = false,
  placeholder,
  help,
  error,
  errorKey,
  rows = 3,
}: L10nTextAreaProps) {
  const inputId = useId();
  const currentVal = value[lang] ?? '';
  const fallbackPlaceholder =
    lang !== 'kr' && !currentVal && value.kr ? value.kr : placeholder;

  return (
    <FieldRow
      label={label}
      htmlFor={inputId}
      required={required}
      help={help}
      error={error}
      errorKey={errorKey}
    >
      <ByteLimitInput
        id={inputId}
        textarea
        rows={rows}
        value={currentVal}
        onChange={(str) =>
          onChange({
            ...value,
            [lang]: str === '' ? null : str,
          })
        }
        maxBytes={maxBytes}
        placeholder={fallbackPlaceholder}
        disabled={disabled}
        status={error ? 'error' : undefined}
      />
    </FieldRow>
  );
}

// ───────── 링크 입력 (LinkInput, http:// · https:// · /) ─────────

export type LinkInputProps = {
  label?: string;
  value: string | null | undefined;
  onChange: (next: string) => void;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  help?: ReactNode;
  error?: string;
  errorKey?: string;
  /** true면 FieldRow 없이 입력란만 렌더링 (전체보기 링크 내부 등) */
  bare?: boolean;
  'aria-label'?: string;
};

export function LinkInput({
  label = '링크',
  value,
  onChange,
  required = false,
  disabled = false,
  placeholder = 'https:// 또는 /로 시작하는 주소',
  help,
  error,
  errorKey,
  bare = false,
  'aria-label': ariaLabel,
}: LinkInputProps) {
  const inputId = useId();
  const isTabActive = useContext(SectionTabActiveContext);

  const control = (
    <ByteLimitInput
      id={bare ? undefined : inputId}
      aria-label={bare ? (ariaLabel ?? label) : undefined}
      value={value ?? ''}
      onChange={onChange}
      maxBytes={500}
      placeholder={placeholder}
      disabled={disabled}
      status={error ? 'error' : undefined}
    />
  );

  if (bare) {
    return (
      <div className="pge-link-bare" data-error-key={errorKey}>
        {control}
        {error && (
          <div
            className="sys-form-error"
            role={isTabActive ? 'alert' : undefined}
          >
            {error}
          </div>
        )}
      </div>
    );
  }

  return (
    <FieldRow
      label={label}
      htmlFor={inputId}
      required={required}
      help={help}
      error={error}
      errorKey={errorKey}
    >
      {control}
    </FieldRow>
  );
}

// ───────── 데이터 연결 블록 공통: 전체보기 링크 (MoreLinkField) ─────────

export type MoreLinkFieldProps = {
  value: MoreLink;
  onChange: (next: MoreLink) => void;
  disabled?: boolean;
  error?: string;
  errorKey?: string;
};

export function MoreLinkField({
  value,
  onChange,
  disabled = false,
  error,
  errorKey,
}: MoreLinkFieldProps) {
  return (
    <FieldRow label="전체보기 링크" help="표시를 켜면 주소 입력란이 열립니다.">
      <div className="pge-more-link-row">
        <Checkbox
          checked={value.show}
          disabled={disabled}
          onChange={(e) =>
            onChange({
              ...value,
              show: e.target.checked,
            })
          }
        >
          표시
        </Checkbox>
        {value.show && (
          <LinkInput
            bare
            aria-label="전체보기 링크 주소"
            value={value.url ?? ''}
            onChange={(url) =>
              onChange({
                ...value,
                url: url === '' ? null : url,
              })
            }
            disabled={disabled}
            error={error}
            errorKey={errorKey}
          />
        )}
      </div>
    </FieldRow>
  );
}

// ───────── 접을 수 있는 카드·항목 순서 편집 목록 (ItemListEditor) ─────────

export type ItemListEditorProps<T extends { id: string }> = {
  items: T[];
  unit: '카드' | '항목' | '행';
  min: number;
  max: number;
  disabled?: boolean;
  getTitle: (item: T, index: number) => string;
  renderBody: (item: T, index: number) => ReactNode;
  onChange: (next: T[]) => void;
  onCreateItem: (nextOrderNum: number) => T;
  errorItemIds?: ReadonlySet<string>;
  /** 검증 오류가 발생한 접힌 항목을 자동으로 펼치기 위한 트리거 */
  forceExpand?: { itemId: string; nonce: number } | null;
};

type SortableItemBoxProps = {
  id: string;
  index: number;
  total: number;
  unit: '카드' | '항목' | '행';
  titleText: string;
  expanded: boolean;
  hasError: boolean;
  disabled: boolean;
  onToggle: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
  children: ReactNode;
};

function SortableItemBox({
  id,
  index,
  total,
  unit,
  titleText,
  expanded,
  hasError,
  disabled,
  onToggle,
  onMoveUp,
  onMoveDown,
  onDelete,
  children,
}: SortableItemBoxProps) {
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

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`pge-item-card${isDragging ? ' is-dragging' : ''}${expanded ? ' is-expanded' : ''}`}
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
          className="pge-item-toggle"
          aria-expanded={expanded}
          onClick={onToggle}
        >
          <span className="pge-item-caret" aria-hidden="true">
            {expanded ? <DownOutlined /> : <RightOutlined />}
          </span>
          <span className="pge-item-label">
            {unit} {index + 1}
          </span>
          <span className="pge-item-sep">·</span>
          <span className="pge-item-title">{titleText || '(내용 없음)'}</span>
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
            <Button size="small" onClick={onDelete}>
              삭제
            </Button>
          </div>
        )}
      </div>

      {expanded && <div className="pge-item-card-body">{children}</div>}
    </div>
  );
}

export function ItemListEditor<T extends { id: string }>({
  items,
  unit,
  min,
  max,
  disabled = false,
  getTitle,
  renderBody,
  onChange,
  onCreateItem,
  errorItemIds,
  forceExpand,
}: ItemListEditorProps<T>) {
  const isTabActive = useContext(SectionTabActiveContext);
  // 첫 번째 카드·항목은 기본적으로 펼쳐 둔다 (pge.html 와이어프레임 · T18 완료 기준)
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    if (items[0]) {
      init[items[0].id] = true;
    }
    if (forceExpand?.itemId) {
      init[forceExpand.itemId] = true;
    }
    return init;
  });
  const [minWarnMsg, setMinWarnMsg] = useState<string | null>(null);

  // 검증 오류가 있는 접힌 항목 자동 펼치기
  useEffect(() => {
    if (!forceExpand) return;
    setExpandedIds((prev) => ({ ...prev, [forceExpand.itemId]: true }));
  }, [forceExpand]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const ids = items.map((it) => it.id);
  const atMax = items.length >= max;

  const handleDragEnd = (event: DragEndEvent) => {
    if (disabled) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = ids.indexOf(String(active.id));
    const newIndex = ids.indexOf(String(over.id));
    if (oldIndex === -1 || newIndex === -1) return;
    setMinWarnMsg(null);
    onChange(arrayMove(items, oldIndex, newIndex));
  };

  const handleMove = (from: number, to: number) => {
    if (disabled || to < 0 || to >= items.length) return;
    setMinWarnMsg(null);
    onChange(arrayMove(items, from, to));
  };

  const handleDelete = (idx: number) => {
    if (disabled) return;
    if (items.length <= min) {
      const subject = unit === '카드' ? '카드는' : unit === '행' ? '행은' : '항목은';
      const msg = `${subject} ${min}개 이상 있어야 합니다.`;
      setMinWarnMsg(msg);
      getMessageApi().warning(msg);
      return;
    }
    setMinWarnMsg(null);
    const removed = items[idx];
    const next = items.filter((_, i) => i !== idx);
    onChange(next);
    if (removed) {
      setExpandedIds((prev) => {
        const copy = { ...prev };
        delete copy[removed.id];
        return copy;
      });
    }
  };

  const handleAdd = () => {
    if (disabled || atMax) return;
    setMinWarnMsg(null);
    const newItem = onCreateItem(items.length + 1);
    onChange([...items, newItem]);
    setExpandedIds((prev) => ({ ...prev, [newItem.id]: true }));
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="pge-item-list-wrap">
      <div className="pge-item-list-header">
        <span className="pge-item-list-title">
          {unit} 목록 ({items.length} / {max})
        </span>
        <span className="pge-item-list-hint">
          {min}~{max}개
        </span>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <div className="pge-item-list">
            {items.map((item, idx) => (
              <SortableItemBox
                key={item.id}
                id={item.id}
                index={idx}
                total={items.length}
                unit={unit}
                titleText={getTitle(item, idx)}
                expanded={Boolean(expandedIds[item.id])}
                hasError={Boolean(errorItemIds?.has(item.id))}
                disabled={disabled}
                onToggle={() => toggleExpand(item.id)}
                onMoveUp={() => handleMove(idx, idx - 1)}
                onMoveDown={() => handleMove(idx, idx + 1)}
                onDelete={() => handleDelete(idx)}
              >
                {renderBody(item, idx)}
              </SortableItemBox>
            ))}
          </div>
        </SortableContext>
      </DndContext>

      {minWarnMsg && (
        <div
          className="sys-form-error pge-item-warn"
          role={isTabActive ? 'alert' : undefined}
        >
          {minWarnMsg}
        </div>
      )}

      {!disabled && (
        <div className="pge-item-list-footer">
          <Button
            icon={<PlusOutlined />}
            disabled={atMax}
            onClick={handleAdd}
          >
            {unit} 추가
          </Button>
          {atMax && (
            <span className="pge-item-limit-msg" role="status">
              최대 {max}개까지 넣을 수 있습니다.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
