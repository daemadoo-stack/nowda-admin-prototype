import { Button, Select } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuthStore } from '../../app/authStore';
import { usePerm } from '../../app/permission';
import { confirmUnsaved, getMessageApi } from '../../app/unsaved';
import { ContentSearchModal } from '../../components/ContentSearchModal';
import { KeywordSearch } from '../../components/KeywordSearch';
import { PagePanel } from '../../components/PagePanel';
import { SearchBar, SearchItem } from '../../components/SearchBar';
import { SortableList } from '../../components/SortableList';
import { useDb } from '../../data/db';
import { activeCodes } from '../../data/selectors';
import type { LangCd, MockVjContent, VjDgtThemeTravel } from '../../data/types';
import { includesText } from '../../lib/filters';
import { nowStr } from '../../lib/format';
import { LANGS } from '../../lib/langs';
import { SplitDetailEmpty, SplitListLayout } from '../common/SplitListLayout';
import { ThemeForm } from './ThemeForm';

const VALID_LANG_SET = new Set<string>(LANGS.map((l) => l.code));
const KEYWORD_FIELDS = [{ value: 'title', label: '타이틀' }];
const EMPTY_GUIDE = '왼쪽 목록에서 [상세정보]를 누르거나 [추가]를 눌러 테마여행을 등록하세요.';
const ORDER_BLOCKED_REASON = '검색 조건을 모두 지우면 순서를 바꿀 수 있습니다.';

type ThemeDetailState =
  | { mode: 'empty' }
  | { mode: 'create'; langCd: LangCd; contentsId: string }
  | { mode: 'edit'; themeId: string };

/**
 * MAIN-02 테마여행 관리 (기획서 6.2절, main-evt.html MAIN-02)
 */
export function ThemePage() {
  const perm = usePerm();
  const canEdit = perm.update;

  const themes = useDb((s) => s.tables.VJ_DGT_THEME_TRAVEL);
  const codeGroups = useDb((s) => s.tables.NWD_CODE_GROUP);
  const codes = useDb((s) => s.tables.NWD_CODE);

  const [langCd, setLangCd] = useState<LangCd>('kr');
  const [keyword, setKeyword] = useState<string>('');

  const [draftOrderIds, setDraftOrderIds] = useState<string[] | null>(null);
  const [detail, setDetail] = useState<ThemeDetailState>({ mode: 'empty' });
  const [formSessionKey, setFormSessionKey] = useState<number>(0);
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);

  const formDirtyRef = useRef<boolean>(false);
  const handleDirtyChange = useCallback((dirty: boolean) => {
    formDirtyRef.current = dirty;
  }, []);

  // 수정 권한이 사라지면 추가 팝업과 신규 폼 정리
  useEffect(() => {
    if (!canEdit) {
      if (addModalOpen) setAddModalOpen(false);
      if (detail.mode === 'create') setDetail({ mode: 'empty' });
    }
  }, [canEdit, addModalOpen, detail.mode]);

  // 수정 중인 테마여행이 외부에서 삭제된 경우 빈 안내로 정리
  useEffect(() => {
    if (
      detail.mode === 'edit' &&
      !themes.some((t) => t.THEMEID === detail.themeId)
    ) {
      setDetail({ mode: 'empty' });
    }
  }, [themes, detail]);

  const langOptions = useMemo(() => {
    const active = activeCodes(
      { NWD_CODE_GROUP: codeGroups, NWD_CODE: codes },
      'langcd'
    ).filter((c) => VALID_LANG_SET.has(c.CODE));
    if (active.length === 0) {
      return LANGS.map((l) => ({ value: l.code, label: l.name }));
    }
    return active.map((c) => ({ value: c.CODE as LangCd, label: c.CODE_NAME }));
  }, [codeGroups, codes]);

  const hasExtraFilter = keyword.trim() !== '';

  const baseLangThemes = useMemo(() => {
    return themes
      .filter((t) => t.LANGCD === langCd)
      .sort(
        (a, b) => a.SORT_ORDER - b.SORT_ORDER || a.THEMEID.localeCompare(b.THEMEID)
      );
  }, [themes, langCd]);

  const orderedLangThemes = useMemo(() => {
    if (!draftOrderIds) return baseLangThemes;
    const byId = new Map(baseLangThemes.map((t) => [t.THEMEID, t]));
    const ordered: VjDgtThemeTravel[] = [];
    const seen = new Set<string>();
    for (const id of draftOrderIds) {
      const found = byId.get(id);
      if (found) {
        ordered.push(found);
        seen.add(id);
      }
    }
    for (const row of baseLangThemes) {
      if (!seen.has(row.THEMEID)) {
        ordered.push(row);
      }
    }
    return ordered;
  }, [baseLangThemes, draftOrderIds]);

  const filteredThemes = useMemo(() => {
    const source = hasExtraFilter ? baseLangThemes : orderedLangThemes;
    return source.filter((t) => includesText(t.TITLE, keyword));
  }, [hasExtraFilter, baseLangThemes, orderedLangThemes, keyword]);

  const handleLangChange = async (nextLang: LangCd) => {
    if (nextLang === langCd) return;
    if (formDirtyRef.current) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    formDirtyRef.current = false;
    setLangCd(nextLang);
    setDraftOrderIds(null);
    setDetail({ mode: 'empty' });
  };

  const handleAddClick = async () => {
    if (!canEdit) return;
    if (formDirtyRef.current) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    setAddModalOpen(true);
  };

  const handleAddContentSelected = (content: MockVjContent) => {
    formDirtyRef.current = false;
    setDetail({ mode: 'create', langCd, contentsId: content.CONTENTSID });
    setFormSessionKey((k) => k + 1);
  };

  const handleSelectTheme = async (themeId: string) => {
    if (detail.mode === 'edit' && detail.themeId === themeId) return;
    if (formDirtyRef.current) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    formDirtyRef.current = false;
    setDetail({ mode: 'edit', themeId });
    setFormSessionKey((k) => k + 1);
  };

  const handleReorder = (nextItems: VjDgtThemeTravel[]) => {
    if (!canEdit || hasExtraFilter) return;
    setDraftOrderIds(nextItems.map((t) => t.THEMEID));
  };

  const handleApplyOrder = () => {
    if (!canEdit || hasExtraFilter) return;
    const orderMap = new Map<string, number>();
    orderedLangThemes.forEach((row, idx) => {
      orderMap.set(row.THEMEID, idx + 1);
    });

    const db = useDb.getState();
    const actor = useAuthStore.getState().session?.ADMIN_ID ?? 'admin';
    const now = nowStr();

    const nextRows = db.tables.VJ_DGT_THEME_TRAVEL.map((row) => {
      if (row.LANGCD !== langCd) return row;
      const nextSort = orderMap.get(row.THEMEID);
      if (nextSort == null) return row;
      return {
        ...row,
        SORT_ORDER: nextSort,
        MODIFIER: actor,
        CHANGED: now,
      };
    });

    db.replaceRows('VJ_DGT_THEME_TRAVEL', nextRows);
    setDraftOrderIds(null);
    getMessageApi().success('순서를 적용했습니다.');
  };

  const handleCreated = useCallback((newThemeId: string) => {
    setDetail({ mode: 'edit', themeId: newThemeId });
  }, []);

  const handleDeleted = useCallback(() => {
    formDirtyRef.current = false;
    setDetail({ mode: 'empty' });
  }, []);

  const handleCancelCreate = useCallback(() => {
    formDirtyRef.current = false;
    setDetail({ mode: 'empty' });
  }, []);

  const selectedThemeId = detail.mode === 'edit' ? detail.themeId : null;

  return (
    <PagePanel title="테마여행 관리">
      <SearchBar>
        <SearchItem label="언어">
          <Select<LangCd>
            aria-label="언어"
            value={langCd}
            options={langOptions}
            onChange={(val) => void handleLangChange(val)}
            style={{ width: 124 }}
          />
        </SearchItem>

        <SearchItem label="타이틀">
          <KeywordSearch
            fields={KEYWORD_FIELDS}
            onSearch={(_field, text) => setKeyword(text)}
          />
        </SearchItem>
      </SearchBar>

      <SplitListLayout
        listAriaLabel="테마여행 목록"
        detailAriaLabel="테마여행 상세"
        totalCount={filteredThemes.length}
        leftActions={
          canEdit ? (
            <>
              <Button type="primary" onClick={() => void handleAddClick()}>
                추가
              </Button>
              <Button disabled={hasExtraFilter} onClick={handleApplyOrder}>
                순서적용
              </Button>
            </>
          ) : null
        }
        list={
          <SortableList<VjDgtThemeTravel>
            items={filteredThemes}
            getId={(item) => item.THEMEID}
            selectedId={selectedThemeId}
            disabled={!canEdit || hasExtraFilter}
            disabledReason={canEdit && hasExtraFilter ? ORDER_BLOCKED_REASON : undefined}
            onChange={handleReorder}
            renderItem={(item) => (
              <div className="split-card">
                <div className="split-card-info">
                  <div className="split-card-head">
                    <span className="split-card-title">{item.TITLE}</span>
                  </div>
                  <div className="split-card-meta mono-text">
                    {item.CONTENTSID ?? '-'}
                  </div>
                </div>
                <div className="split-card-action">
                  <Button
                    size="small"
                    onClick={() => void handleSelectTheme(item.THEMEID)}
                  >
                    상세정보
                  </Button>
                </div>
              </div>
            )}
          />
        }
        detail={
          detail.mode === 'empty' ? (
            <SplitDetailEmpty message={EMPTY_GUIDE} />
          ) : (
            <ThemeForm
              key={formSessionKey}
              mode={detail.mode}
              themeId={detail.mode === 'edit' ? detail.themeId : null}
              langCd={detail.mode === 'create' ? detail.langCd : langCd}
              initialContentsId={detail.mode === 'create' ? detail.contentsId : ''}
              onCreated={handleCreated}
              onDeleted={handleDeleted}
              onCancelCreate={handleCancelCreate}
              onDirtyChange={handleDirtyChange}
            />
          )
        }
      />

      {canEdit && (
        <ContentSearchModal
          open={addModalOpen}
          onClose={() => setAddModalOpen(false)}
          onSelect={handleAddContentSelected}
        />
      )}
    </PagePanel>
  );
}
