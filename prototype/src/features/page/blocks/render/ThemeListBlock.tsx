import { useEffect, useMemo, useState } from 'react';
import { StoredImage } from '../../../../components/StoredImage';
import type { ThemeListSection } from '../../../../data/pageSchema';
import { buildContentsMap } from '../../../../data/selectors';
import type { VjDgtThemeTravel } from '../../../../data/types';
import {
  EmptyDataNotice,
  pickText,
  RenderText,
  SectionShell,
  type BlockRenderProps,
} from './common';

function chunkArray<T>(list: readonly T[], size: number): T[][] {
  const pages: T[][] = [];
  for (let i = 0; i < list.length; i += size) {
    pages.push(list.slice(i, i + size));
  }
  return pages;
}

/**
 * 테마여행 목록 (themeList):
 * - 제목 + 전체보기
 * - 카드: 연결 콘텐츠 사진 · 테마 타이틀
 * - PC: 한 줄 4장 + 좌우 넘김 / 모바일: 한 줄 2장 + 아래 점
 * - 데이터 0건이면 회색 점선 상자
 */
export function ThemeListBlock({
  section,
  lang,
  device,
  isPublishLang = true,
  data,
  tables,
}: BlockRenderProps<ThemeListSection, VjDgtThemeTravel>) {
  const items = data ?? [];
  const [pageIdx, setPageIdx] = useState(0);

  const contentsMap = useMemo(
    () => buildContentsMap(tables?.MOCK_VJ_CONTENTS ?? []),
    [tables?.MOCK_VJ_CONTENTS]
  );

  const perPage = device === 'pc' ? 4 : 2;
  const pages = useMemo(() => chunkArray(items, perPage), [items, perPage]);
  const totalPages = pages.length;

  useEffect(() => {
    setPageIdx(0);
  }, [device, lang, items.length]);

  const title = pickText(section.title, lang, isPublishLang, true);
  const safePage = totalPages > 0 ? Math.min(pageIdx, totalPages - 1) : 0;

  return (
    <SectionShell section={section} device={device}>
      <div className={`pge-pv-data-head is-${device}`}>
        <div className="pge-pv-data-head-left">
          <h2 className="pge-pv-section-title">
            <RenderText picked={title} />
          </h2>
        </div>

        <div className="pge-pv-data-head-right">
          {device === 'pc' && totalPages > 1 && (
            <div className="pge-pv-pager-arrows">
              <button
                type="button"
                className="pge-pv-arrow-btn"
                aria-label="이전 테마여행 목록"
                disabled={safePage === 0}
                onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
              >
                ‹
              </button>
              <span className="pge-pv-pager-num">
                {safePage + 1} / {totalPages}
              </span>
              <button
                type="button"
                className="pge-pv-arrow-btn"
                aria-label="다음 테마여행 목록"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPageIdx((p) => Math.min(totalPages - 1, p + 1))}
              >
                ›
              </button>
            </div>
          )}
          {section.more.show && (
            <button
              type="button"
              className="pge-pv-more-btn"
              onClick={(e) => e.preventDefault()}
            >
              전체보기 ›
            </button>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyDataNotice />
      ) : (
        <div className="pge-pv-carousel">
          <div className="pge-pv-carousel-viewport">
            <div
              className="pge-pv-carousel-track"
              style={{ transform: `translateX(-${safePage * 100}%)` }}
            >
              {pages.map((pageItems, pIndex) => (
                <div
                  key={`page-${pIndex}`}
                  className={`pge-pv-card-page is-${device}`}
                  style={{
                    gridTemplateColumns: `repeat(${perPage}, minmax(0, 1fr))`,
                  }}
                >
                  {pageItems.map((theme) => {
                    const linked = theme.CONTENTSID
                      ? contentsMap.get(theme.CONTENTSID)
                      : undefined;
                    const thumb = linked?.THUMBNAIL ?? null;

                    return (
                      <article
                        key={theme.THEMEID}
                        className="pge-pv-theme-card"
                        data-theme-id={theme.THEMEID}
                      >
                        <div className="pge-pv-card-thumb">
                          <StoredImage
                            src={thumb}
                            alt={theme.TITLE}
                            width="100%"
                            height={device === 'pc' ? 168 : 112}
                            className="pge-pv-card-img"
                          />
                        </div>
                        <div className="pge-pv-card-body">
                          <h3 className="pge-pv-card-title" title={theme.TITLE}>
                            {theme.TITLE}
                          </h3>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {device === 'mobile' && totalPages > 1 && (
            <div className="pge-pv-dots" role="tablist" aria-label="테마여행 페이지">
              {pages.map((_, idx) => (
                <button
                  key={`dot-${idx}`}
                  type="button"
                  aria-label={`${idx + 1}페이지`}
                  aria-current={idx === safePage ? 'true' : undefined}
                  className={`pge-pv-dot${idx === safePage ? ' is-active' : ''}`}
                  onClick={() => setPageIdx(idx)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </SectionShell>
  );
}
