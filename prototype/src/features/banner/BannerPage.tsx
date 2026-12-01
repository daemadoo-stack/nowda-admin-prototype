import { Button, Select } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuthStore } from '../../app/authStore';
import { usePerm } from '../../app/permission';
import { confirmUnsaved, getMessageApi } from '../../app/unsaved';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { KeywordSearch } from '../../components/KeywordSearch';
import { PagePanel } from '../../components/PagePanel';
import { SearchBar, SearchItem } from '../../components/SearchBar';
import { SortableList } from '../../components/SortableList';
import { YnSelect, type YnSelectValue } from '../../components/YnSelect';
import { YnTag } from '../../components/YnTag';
import { useDb } from '../../data/db';
import { activeCodes } from '../../data/selectors';
import type { LangCd, VjDgtBanner } from '../../data/types';
import { inDateRange, includesText, type DateRange } from '../../lib/filters';
import { fmtDate, fmtPeriod, nowStr } from '../../lib/format';
import { LANGS } from '../../lib/langs';
import { SplitDetailEmpty, SplitListLayout } from '../common/SplitListLayout';
import { BannerForm } from './BannerForm';

const VALID_LANG_SET = new Set<string>(LANGS.map((l) => l.code));
const KEYWORD_FIELDS = [{ value: 'name', label: '배너명' }];
const EMPTY_GUIDE = '왼쪽 목록에서 [상세정보]를 누르거나 [추가]를 눌러 배너를 등록하세요.';
const ORDER_BLOCKED_REASON = '검색 조건을 모두 지우면 순서를 바꿀 수 있습니다.';

type BannerDetailState =
  | { mode: 'empty' }
  | { mode: 'create'; langCd: LangCd }
  | { mode: 'edit'; bannerId: string };

/**
 * MAIN-01 메인 배너 관리 (기획서 6.1절, main-evt.html MAIN-01)
 */
export function BannerPage() {
  const perm = usePerm();
  const canEdit = perm.update;

  const banners = useDb((s) => s.tables.VJ_DGT_BANNER);
  const codeGroups = useDb((s) => s.tables.NWD_CODE_GROUP);
  const codes = useDb((s) => s.tables.NWD_CODE);

  const [langCd, setLangCd] = useState<LangCd>('kr');
  const [useYn, setUseYn] = useState<YnSelectValue>('all');
  const [createdRange, setCreatedRange] = useState<DateRange>([null, null]);
  const [keyword, setKeyword] = useState<string>('');

  const [draftOrderIds, setDraftOrderIds] = useState<string[] | null>(null);
  const [detail, setDetail] = useState<BannerDetailState>({ mode: 'empty' });
  const [formSessionKey, setFormSessionKey] = useState<number>(0);

  const formDirtyRef = useRef<boolean>(false);
  const handleDirtyChange = useCallback((dirty: boolean) => {
    formDirtyRef.current = dirty;
  }, []);

  // 수정 권한이 사라지면 신규 폼은 빈 안내로 되돌림
  useEffect(() => {
    if (!canEdit && detail.mode === 'create') {
      setDetail({ mode: 'empty' });
    }
  }, [canEdit, detail.mode]);

  // 수정 중인 배너가 외부에서 삭제된 경우 빈 안내로 정리
  useEffect(() => {
    if (
      detail.mode === 'edit' &&
      !banners.some((b) => b.BANNERID === detail.bannerId)
    ) {
      setDetail({ mode: 'empty' });
    }
  }, [banners, detail]);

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

  const hasExtraFilter =
    useYn !== 'all' ||
    createdRange[0] != null ||
    createdRange[1] != null ||
    keyword.trim() !== '';

  const baseLangBanners = useMemo(() => {
    return banners
      .filter((b) => b.LANGCD === langCd)
      .sort(
        (a, b) => a.SORT_ORDER - b.SORT_ORDER || a.BANNERID.localeCompare(b.BANNERID)
      );
  }, [banners, langCd]);

  const orderedLangBanners = useMemo(() => {
    if (!draftOrderIds) return baseLangBanners;
    const byId = new Map(baseLangBanners.map((b) => [b.BANNERID, b]));
    const ordered: VjDgtBanner[] = [];
    const seen = new Set<string>();
    for (const id of draftOrderIds) {
      const found = byId.get(id);
      if (found) {
        ordered.push(found);
        seen.add(id);
      }
    }
    for (const row of baseLangBanners) {
      if (!seen.has(row.BANNERID)) {
        ordered.push(row);
      }
    }
    return ordered;
  }, [baseLangBanners, draftOrderIds]);

  const filteredBanners = useMemo(() => {
    const source = hasExtraFilter ? baseLangBanners : orderedLangBanners;
    return source.filter((b) => {
      if (useYn !== 'all' && b.USEYN !== useYn) return false;
      if (!inDateRange(b.CREATED, createdRange)) return false;
      if (!includesText(b.BANNER_NAME, keyword)) return false;
      return true;
    });
  }, [hasExtraFilter, baseLangBanners, orderedLangBanners, useYn, createdRange, keyword]);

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

  const handleAdd = async () => {
    if (!canEdit) return;
    if (formDirtyRef.current) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    formDirtyRef.current = false;
    setDetail({ mode: 'create', langCd });
    setFormSessionKey((k) => k + 1);
  };

  const handleSelectBanner = async (bannerId: string) => {
    if (detail.mode === 'edit' && detail.bannerId === bannerId) return;
    if (formDirtyRef.current) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    formDirtyRef.current = false;
    setDetail({ mode: 'edit', bannerId });
    setFormSessionKey((k) => k + 1);
  };

  const handleReorder = (nextItems: VjDgtBanner[]) => {
    if (!canEdit || hasExtraFilter) return;
    setDraftOrderIds(nextItems.map((b) => b.BANNERID));
  };

  const handleApplyOrder = () => {
    if (!canEdit || hasExtraFilter) return;
    const orderMap = new Map<string, number>();
    orderedLangBanners.forEach((row, idx) => {
      orderMap.set(row.BANNERID, idx + 1);
    });

    const db = useDb.getState();
    const actor = useAuthStore.getState().session?.ADMIN_ID ?? 'admin';
    const now = nowStr();

    const nextRows = db.tables.VJ_DGT_BANNER.map((row) => {
      if (row.LANGCD !== langCd) return row;
      const nextSort = orderMap.get(row.BANNERID);
      if (nextSort == null) return row;
      return {
        ...row,
        SORT_ORDER: nextSort,
        MODIFIER: actor,
        CHANGED: now,
      };
    });

    db.replaceRows('VJ_DGT_BANNER', nextRows);
    setDraftOrderIds(null);
    getMessageApi().success('순서를 적용했습니다.');
  };

  const handleCreated = useCallback((newBannerId: string) => {
    setDetail({ mode: 'edit', bannerId: newBannerId });
  }, []);

  const handleDeleted = useCallback(() => {
    formDirtyRef.current = false;
    setDetail({ mode: 'empty' });
  }, []);

  const handleCancelCreate = useCallback(() => {
    formDirtyRef.current = false;
    setDetail({ mode: 'empty' });
  }, []);

  const selectedBannerId = detail.mode === 'edit' ? detail.bannerId : null;

  return (
    <PagePanel title="메인 배너 관리">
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

        <SearchItem label="사용여부">
          <YnSelect value={useYn} onChange={setUseYn} />
        </SearchItem>

        <SearchItem label="등록일">
          <DateRangeFilter value={createdRange} onChange={setCreatedRange} />
        </SearchItem>

        <SearchItem label="배너명">
          <KeywordSearch
            fields={KEYWORD_FIELDS}
            onSearch={(_field, text) => setKeyword(text)}
          />
        </SearchItem>
      </SearchBar>

      <SplitListLayout
        listAriaLabel="메인 배너 목록"
        detailAriaLabel="메인 배너 상세"
        totalCount={filteredBanners.length}
        leftActions={
          canEdit ? (
            <>
              <Button type="primary" onClick={() => void handleAdd()}>
                추가
              </Button>
              <Button disabled={hasExtraFilter} onClick={handleApplyOrder}>
                순서적용
              </Button>
            </>
          ) : null
        }
        list={
          <SortableList<VjDgtBanner>
            items={filteredBanners}
            getId={(item) => item.BANNERID}
            selectedId={selectedBannerId}
            disabled={!canEdit || hasExtraFilter}
            disabledReason={canEdit && hasExtraFilter ? ORDER_BLOCKED_REASON : undefined}
            onChange={handleReorder}
            renderItem={(item) => (
              <div className="split-card">
                <div className="split-card-info">
                  <div className="split-card-head">
                    <span className="split-card-title">{item.BANNER_NAME}</span>
                    <YnTag value={item.USEYN} />
                  </div>
                  <div className="split-card-meta">
                    노출기간 {fmtPeriod(item.STDAY, item.FNSDAY)}
                  </div>
                  <div className="split-card-meta">등록일 {fmtDate(item.CREATED)}</div>
                </div>
                <div className="split-card-action">
                  <Button
                    size="small"
                    onClick={() => void handleSelectBanner(item.BANNERID)}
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
            <BannerForm
              key={formSessionKey}
              mode={detail.mode}
              bannerId={detail.mode === 'edit' ? detail.bannerId : null}
              langCd={detail.mode === 'create' ? detail.langCd : langCd}
              onCreated={handleCreated}
              onDeleted={handleDeleted}
              onCancelCreate={handleCancelCreate}
              onDirtyChange={handleDirtyChange}
            />
          )
        }
      />
    </PagePanel>
  );
}
