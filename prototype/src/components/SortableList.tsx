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
import { Button } from 'antd';
import type { ReactNode } from 'react';

export type SortableListProps<T> = {
  items: T[];
  getId: (item: T) => string;
  renderItem: (item: T, index: number) => ReactNode;
  onChange: (items: T[]) => void;
  disabled?: boolean;
  disabledReason?: string;
  selectedId?: string | null;
  showOrderNumber?: boolean;
};

type SortableRowProps = {
  id: string;
  index: number;
  total: number;
  disabled: boolean;
  selected: boolean;
  showOrderNumber: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  children: ReactNode;
};

function SortableRow({
  id,
  index,
  total,
  disabled,
  selected,
  showOrderNumber,
  onMoveUp,
  onMoveDown,
  children,
}: SortableRowProps) {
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
      data-selected={selected ? 'true' : undefined}
      className={`sortable-row${isDragging ? ' is-dragging' : ''}${disabled ? ' is-disabled' : ''}${selected ? ' is-selected' : ''}`}
    >
      {showOrderNumber && (
        <span className="sortable-order-num" aria-label={`순서 ${index + 1}`}>
          {index + 1}
        </span>
      )}

      <button
        type="button"
        className="sortable-handle"
        aria-label="끌어서 순서 변경"
        title="끌어서 순서 변경"
        disabled={disabled}
        {...attributes}
        {...(disabled ? {} : listeners)}
      >
        ☰
      </button>

      <div className="sortable-content">{children}</div>

      <div className="sortable-controls">
        <Button
          size="small"
          aria-label="위로"
          title="위로"
          disabled={disabled || index === 0}
          onClick={onMoveUp}
        >
          ↑
        </Button>
        <Button
          size="small"
          aria-label="아래로"
          title="아래로"
          disabled={disabled || index === total - 1}
          onClick={onMoveDown}
        >
          ↓
        </Button>
      </div>
    </div>
  );
}

/**
 * 끌어 놓기 + ↑·↓ 버튼 순서 변경 세로 목록 (기획서 4.5절 R-11, 4.6절, D-15②)
 */
export function SortableList<T>({
  items,
  getId,
  renderItem,
  onChange,
  disabled = false,
  disabledReason,
  selectedId = null,
  showOrderNumber = false,
}: SortableListProps<T>) {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 4 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const ids = items.map(getId);

  const handleDragEnd = (event: DragEndEvent) => {
    if (disabled) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = ids.indexOf(String(active.id));
    const newIndex = ids.indexOf(String(over.id));
    if (oldIndex === -1 || newIndex === -1) return;
    onChange(arrayMove(items, oldIndex, newIndex));
  };

  const handleMove = (from: number, to: number) => {
    if (disabled) return;
    if (to < 0 || to >= items.length) return;
    onChange(arrayMove(items, from, to));
  };

  return (
    <div className="sortable-list-wrap">
      {disabled && disabledReason && (
        <div className="sortable-disabled-reason">{disabledReason}</div>
      )}

      {items.length === 0 ? (
        <div className="data-table-empty">표시할 데이터가 없습니다.</div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            <div className="sortable-list">
              {items.map((item, index) => {
                const id = ids[index];
                return (
                  <SortableRow
                    key={id}
                    id={id}
                    index={index}
                    total={items.length}
                    disabled={disabled}
                    selected={selectedId !== null && id === selectedId}
                    showOrderNumber={showOrderNumber}
                    onMoveUp={() => handleMove(index, index - 1)}
                    onMoveDown={() => handleMove(index, index + 1)}
                  >
                    {renderItem(item, index)}
                  </SortableRow>
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}
