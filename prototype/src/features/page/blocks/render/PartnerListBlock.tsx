import { useEffect, useMemo, useState } from 'react';
import { StoredImage } from '../../../../components/StoredImage';
import type { PartnerListSection } from '../../../../data/pageSchema';
import {
  buildContentsMap,
  pageBlockData,
  partnerDisplayName,
} from '../../../../data/selectors';
import type { VjDgtPartner } from '../../../../data/types';
import { getLangInfo } from '../../../../lib/langs';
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
 * 혜택 제휴처 목록 (partnerList):
 * - 머리: 제목 + showSortTabs면 '인기'·'최신' 탭(누르면 그 정렬로 다시 그림) + more.show면 오른쪽 '전체보기'
 * - 카드: 썸네일(없으면 연결 콘텐츠 사진) · 표시명(언어별, 없으면 국문) · 1단계 혜택
 * - PC: 한 줄 5장 + 좌우 넘김 / 모바일: 한 줄 2장 + 아래 점
 * - 데이터 0건이면 회색 점선 상자
 */
export function PartnerListBlock({
  section,
  lang,
  device,
  isPublishLang = true,
  data,
  tables,
}: BlockRenderProps<PartnerListSection, VjDgtPartner>) {
  const [activeSort, setActiveSort] = useState<'popular' | 'latest'>(section.sort);
  const [pageIdx, setPageIdx] = useState(0);

  useEffect(() => {
    setActiveSort(section.sort);
  }, [section.sort, section.id]);

  const effectiveLang = isPublishLang ? lang : 'kr';
  const suffix = getLangInfo(effectiveLang).suffix;

  const items = useMemo<VjDgtPartner[]>(() => {
    if (tables) {
      if (activeSort === section.sort && data) {
        return data;
      }
      return pageBlockData(
        tables,
        { ...section, sort: activeSort },
        effectiveLang
      );
    }
    return data ?? [];
  }, [tables, section, activeSort, effectiveLang, data]);

  const contentsMap = useMemo(
    () => buildContentsMap(tables?.MOCK_VJ_CONTENTS ?? []),
    [tables?.MOCK_VJ_CONTENTS]
  );

  const perPage = device === 'pc' ? 5 : 2;
  const pages = useMemo(() => chunkArray(items, perPage), [items, perPage]);
  const totalPages = pages.length;

  useEffect(() => {
    setPageIdx(0);
  }, [activeSort, device, effectiveLang, items.length]);

  const title = pickText(section.title, lang, isPublishLang, true);
  const safePage = totalPages > 0 ? Math.min(pageIdx, totalPages - 1) : 0;

  return (
    <SectionShell section={section} device={device}>
      <div className={`pge-pv-data-head is-${device}`}>
        <div className="pge-pv-data-head-left">
          <h2 className="pge-pv-section-title">
            <RenderText picked={title} />
          </h2>
          {section.showSortTabs && (
            <div
              className="pge-pv-sort-tabs"
              role="tablist"
              aria-label="제휴처 정렬"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeSort === 'popular'}
                className={`pge-pv-sort-tab${activeSort === 'popular' ? ' is-active' : ''}`}
                onClick={() => setActiveSort('popular')}
              >
                인기
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeSort === 'latest'}
                className={`pge-pv-sort-tab${activeSort === 'latest' ? ' is-active' : ''}`}
                onClick={() => setActiveSort('latest')}
              >
                최신
              </button>
            </div>
          )}
        </div>

        <div className="pge-pv-data-head-right">
          {device === 'pc' && totalPages > 1 && (
            <div className="pge-pv-pager-arrows">
              <button
                type="button"
                className="pge-pv-arrow-btn"
                aria-label="이전 제휴처 목록"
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
                aria-label="다음 제휴처 목록"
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
                  {pageItems.map((partner) => {
                    const linked = partner.CONTENTSID
                      ? contentsMap.get(partner.CONTENTSID)
                      : undefined;
                    const thumb = partner.THUMBNAIL ?? linked?.THUMBNAIL ?? null;
                    const langName = partner[`PARTNERNAME_${suffix}`]?.trim();
                    const name =
                      langName || partnerDisplayName(partner, contentsMap);
                    const benefit =
                      partner[`BENEFIT_STEP1_${suffix}`]?.trim() ||
                      partner.BENEFIT_STEP1_KR?.trim() ||
                      '';

                    return (
                      <article
                        key={partner.PARTNERID}
                        className="pge-pv-partner-card"
                        data-partner-id={partner.PARTNERID}
                      >
                        <div className="pge-pv-card-thumb">
                          <StoredImage
                            src={thumb}
                            alt={name}
                            width="100%"
                            height={device === 'pc' ? 148 : 112}
                            className="pge-pv-card-img"
                          />
                        </div>
                        <div className="pge-pv-card-body">
                          <h3 className="pge-pv-card-title" title={name}>
                            {name}
                          </h3>
                          {benefit && (
                            <p className="pge-pv-card-benefit" title={benefit}>
                              {benefit}
                            </p>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {device === 'mobile' && totalPages > 1 && (
            <div className="pge-pv-dots" role="tablist" aria-label="제휴처 페이지">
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
