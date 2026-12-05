import { PlusOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useContext } from 'react';
import { getModalApi } from '../../../../app/unsaved';
import { ByteLimitInput } from '../../../../components/ByteLimitInput';
import {
  emptyL10n,
  type L10n,
  type TableRow,
  type TableSection,
} from '../../../../data/pageSchema';
import {
  createTableRow,
  makeErrorDomKey,
  TABLE_COLUMN_RANGE,
} from '../defs';
import {
  ItemListEditor,
  L10nInput,
  L10nTextArea,
  SectionTabActiveContext,
} from '../fields';
import type { BlockEditorProps } from './types';

const { min: MIN_COLS, max: MAX_COLS } = TABLE_COLUMN_RANGE;

function confirmColumnDelete(): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    getModalApi().confirm({
      title: null,
      icon: null,
      content: '이 열과 모든 행의 같은 칸을 지울까요?',
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}

/**
 * 표 편집 폼 (기획서 6.19·7.8.1절):
 * 제목(선택) · 설명 · 열 머리(2~4, 가로 입력) · 행 목록(1~20) · 표 아래 주석
 * - 열 수·순서는 언어 공통, 열 머리·칸 문구는 고른 언어 탭의 값만 보인다.
 */
export function TableEditor({
  section,
  lang,
  disabled,
  onChange,
  allocItemId,
  getError,
  errorItemIds,
  forceExpand,
}: BlockEditorProps<TableSection>) {
  const isTabActive = useContext(SectionTabActiveContext);
  const colCount = section.headers.length;
  const atMinCols = colCount <= MIN_COLS;
  const atMaxCols = colCount >= MAX_COLS;

  const updateHeader = (index: number, next: L10n) => {
    onChange({
      ...section,
      headers: section.headers.map((h, i) => (i === index ? next : h)),
    });
  };

  const updateCell = (rowIndex: number, cellIndex: number, next: L10n) => {
    onChange({
      ...section,
      rows: section.rows.map((r, ri) =>
        ri === rowIndex
          ? { ...r, cells: r.cells.map((c, ci) => (ci === cellIndex ? next : c)) }
          : r
      ),
    });
  };

  const handleAddColumn = () => {
    if (disabled || atMaxCols) return;
    onChange({
      ...section,
      headers: [...section.headers, emptyL10n()],
      rows: section.rows.map((r) => ({ ...r, cells: [...r.cells, emptyL10n()] })),
    });
  };

  const handleDeleteColumn = async (index: number) => {
    if (disabled || atMinCols) return;
    const ok = await confirmColumnDelete();
    if (!ok) return;
    onChange({
      ...section,
      headers: section.headers.filter((_, i) => i !== index),
      rows: section.rows.map((r) => ({
        ...r,
        cells: r.cells.filter((_, i) => i !== index),
      })),
    });
  };

  const columnLabel = (index: number): string => {
    const name = section.headers[index]?.kr?.trim();
    return name || `열 ${index + 1}`;
  };

  return (
    <div className="pge-block-editor-stack">
      <div className="sys-form-table">
        <L10nInput
          label="제목"
          value={section.title}
          lang={lang}
          onChange={(title) => onChange({ ...section, title })}
          maxBytes={200}
          help="비우면 제목 없이 표만 보입니다."
          disabled={disabled}
          error={getError('title', lang)}
          errorKey={makeErrorDomKey(section.id, 'title', lang)}
        />
        <L10nTextArea
          label="설명"
          rows={2}
          value={section.description}
          lang={lang}
          onChange={(description) => onChange({ ...section, description })}
          maxBytes={500}
          disabled={disabled}
          error={getError('description', lang)}
          errorKey={makeErrorDomKey(section.id, 'description', lang)}
        />
      </div>

      <div className="pge-table-cols-wrap">
        <div className="pge-item-list-header">
          <span className="pge-item-list-title">
            열 머리 ({colCount} / {MAX_COLS})
          </span>
          <span className="pge-item-list-hint">
            {MIN_COLS}~{MAX_COLS}개 · 열 수와 순서는 모든 언어가 같습니다
          </span>
        </div>

        <div className="pge-table-cols">
          {section.headers.map((header, idx) => {
            const fieldKey = `headers.${idx}`;
            const err = getError(fieldKey, lang);
            return (
              <div
                key={idx}
                className="pge-table-col"
                data-error-key={makeErrorDomKey(section.id, fieldKey, lang)}
              >
                <div className="pge-table-col-label is-required">
                  열 머리 {idx + 1}
                </div>
                <ByteLimitInput
                  aria-label={`열 머리 ${idx + 1}`}
                  value={header[lang] ?? ''}
                  onChange={(str) =>
                    updateHeader(idx, { ...header, [lang]: str === '' ? null : str })
                  }
                  maxBytes={50}
                  placeholder={
                    lang !== 'kr' && !header[lang] && header.kr ? header.kr : undefined
                  }
                  disabled={disabled}
                  status={err ? 'error' : undefined}
                />
                {err && (
                  <div
                    className="sys-form-error"
                    role={isTabActive ? 'alert' : undefined}
                  >
                    {err}
                  </div>
                )}
                {!disabled && (
                  <Button
                    size="small"
                    aria-label={`열 ${idx + 1} 삭제`}
                    disabled={atMinCols}
                    onClick={() => void handleDeleteColumn(idx)}
                  >
                    삭제
                  </Button>
                )}
              </div>
            );
          })}
        </div>

        {!disabled && (
          <div className="pge-item-list-footer">
            <Button
              icon={<PlusOutlined />}
              disabled={atMaxCols}
              onClick={handleAddColumn}
            >
              열 추가
            </Button>
            {atMinCols && (
              <span className="pge-item-limit-msg" role="status">
                열은 2개 이상 있어야 합니다.
              </span>
            )}
            {atMaxCols && (
              <span className="pge-item-limit-msg" role="status">
                최대 4개까지 넣을 수 있습니다.
              </span>
            )}
          </div>
        )}
      </div>

      <ItemListEditor<TableRow>
        items={section.rows}
        unit="행"
        min={1}
        max={20}
        disabled={disabled}
        errorItemIds={errorItemIds}
        forceExpand={forceExpand}
        getTitle={(row) => {
          const first = row.cells[0];
          const text = first ? first[lang] || first.kr || '' : '';
          // 칸 안 줄바꿈이 있으면 첫 줄만 머리에 보인다
          return text.split(/\r?\n/)[0];
        }}
        onChange={(rows) => onChange({ ...section, rows })}
        onCreateItem={() => createTableRow(allocItemId(), colCount)}
        renderBody={(row, rowIdx) => (
          <div className="sys-form-table">
            {section.headers.map((_, cellIdx) => (
              <L10nTextArea
                key={cellIdx}
                label={columnLabel(cellIdx)}
                required={cellIdx === 0}
                rows={2}
                help={cellIdx === 0 ? '줄바꿈은 그대로 표시됩니다.' : undefined}
                value={row.cells[cellIdx] ?? emptyL10n()}
                lang={lang}
                onChange={(next) => updateCell(rowIdx, cellIdx, next)}
                maxBytes={200}
                disabled={disabled}
                error={getError(`rows.${row.id}.cells.${cellIdx}`, lang)}
                errorKey={makeErrorDomKey(
                  section.id,
                  `rows.${row.id}.cells.${cellIdx}`,
                  lang
                )}
              />
            ))}
          </div>
        )}
      />

      <div className="sys-form-table">
        <L10nTextArea
          label="표 아래 주석"
          rows={2}
          value={section.note}
          lang={lang}
          onChange={(note) => onChange({ ...section, note })}
          maxBytes={300}
          disabled={disabled}
          error={getError('note', lang)}
          errorKey={makeErrorDomKey(section.id, 'note', lang)}
        />
      </div>
    </div>
  );
}
