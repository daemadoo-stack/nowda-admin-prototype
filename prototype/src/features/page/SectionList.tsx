import { PlusOutlined } from '@ant-design/icons';
import { Button, Tag } from 'antd';
import { SortableList } from '../../components/SortableList';
import type { PageSection } from '../../data/pageSchema';
import {
  BLOCK_DEFS,
  getSectionDisplayTitle,
  isDataBlock,
} from './blocks/defs';

export type SectionListProps = {
  sections: PageSection[];
  selectedId: string | null;
  canEdit: boolean;
  errorSectionIds: ReadonlySet<string>;
  onSelect: (sectionId: string) => void;
  onReorder: (nextSections: PageSection[]) => void;
  onToggleHidden: (sectionId: string) => void;
  onDelete: (sectionId: string) => void;
  onOpenAdd: () => void;
};

/**
 * PGE-02 왼쪽 섹션 목록 (폭 320px, 기획서 6.19절 · pge.html #9~#14)
 * - 수정 권한이 있으면 SortableList(끌어 놓기 + ↑↓) + [숨김]/[보이기] + [×] 삭제 + [섹션 추가]
 * - 수정 권한이 없거나 삭제된 페이지면 순서·숨김·삭제·추가 버튼 없이 섹션 선택만 제공
 */
export function SectionList({
  sections,
  selectedId,
  canEdit,
  errorSectionIds,
  onSelect,
  onReorder,
  onToggleHidden,
  onDelete,
  onOpenAdd,
}: SectionListProps) {
  const hiddenCount = sections.filter((s) => s.hidden).length;

  const renderSectionContent = (section: PageSection, index: number) => {
    const def = BLOCK_DEFS[section.type];
    const title = getSectionDisplayTitle(section);
    const hasError = errorSectionIds.has(section.id);

    return (
      <div
        className={`pge-section-row-inner${section.hidden ? ' is-hidden' : ''}`}
      >
        <button
          type="button"
          className="pge-section-select-btn"
          aria-current={selectedId === section.id ? 'true' : undefined}
          onClick={() => onSelect(section.id)}
        >
          <div className="pge-section-meta">
            <span className="pge-section-order">{index + 1}</span>
            <span className="pge-section-type">{def.name}</span>
            {isDataBlock(section.type) && (
              <Tag className="pge-mini-tag pge-data-tag">데이터</Tag>
            )}
            {section.hidden && (
              <Tag className="pge-mini-tag pge-hidden-tag">숨김</Tag>
            )}
            {hasError && (
              <span
                className="pge-error-dot"
                aria-label="오류 있음"
                title="오류 있음"
              />
            )}
          </div>
          <div className="pge-section-title" title={title}>
            {title}
          </div>
        </button>

        {canEdit && (
          <div className="pge-section-row-actions">
            <Button
              size="small"
              aria-label={section.hidden ? '섹션 보이기' : '섹션 숨기기'}
              title={section.hidden ? '섹션 보이기' : '섹션 숨기기'}
              onClick={(e) => {
                e.stopPropagation();
                onToggleHidden(section.id);
              }}
            >
              {section.hidden ? '보이기' : '숨김'}
            </Button>
            <Button
              size="small"
              aria-label="섹션 삭제"
              title="섹션 삭제"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(section.id);
              }}
            >
              ×
            </Button>
          </div>
        )}
      </div>
    );
  };

  return (
    <aside className="pge-section-list-pane" aria-label="섹션 목록">
      <div className="pge-section-count">
        섹션 <strong>{sections.length}</strong>개 (숨김 {hiddenCount})
      </div>

      {sections.length === 0 ? (
        <div className="pge-section-empty">
          섹션이 없습니다. [섹션 추가]로 블록을 고르세요.
        </div>
      ) : canEdit ? (
        <div className="pge-section-sortable">
          <SortableList<PageSection>
            items={sections}
            getId={(sec) => sec.id}
            selectedId={selectedId}
            onChange={onReorder}
            renderItem={renderSectionContent}
          />
        </div>
      ) : (
        <div className="pge-section-readonly-list">
          {sections.map((sec, index) => {
            const isSelected = selectedId === sec.id;
            return (
              <div
                key={sec.id}
                data-selected={isSelected ? 'true' : undefined}
                className={`pge-section-readonly-row${isSelected ? ' is-selected' : ''}${sec.hidden ? ' is-hidden' : ''}`}
              >
                {renderSectionContent(sec, index)}
              </div>
            );
          })}
        </div>
      )}

      {canEdit && (
        <Button
          block
          icon={<PlusOutlined />}
          className="pge-add-section-btn"
          onClick={onOpenAdd}
        >
          섹션 추가
        </Button>
      )}
    </aside>
  );
}
