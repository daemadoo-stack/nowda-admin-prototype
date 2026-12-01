import { useEffect, useState } from 'react';
import { StoredImage } from '../../../../components/StoredImage';
import type { EventListSection } from '../../../../data/pageSchema';
import type { VjDgtEvent } from '../../../../data/types';
import { fmtPeriod } from '../../../../lib/format';
import { getLangInfo } from '../../../../lib/langs';
import {
  EmptyDataNotice,
  pickText,
  RenderText,
  SectionShell,
  type BlockRenderProps,
} from './common';

/**
 * 이벤트 목록 (eventList):
 * - 제목 + 전체보기
 * - 큰 이미지 슬라이드 + PC는 아래 작은 그림 줄 / 모바일은 이미지 슬라이드 + 점
 * - 데이터 0건이면 회색 점선 상자
 */
export function EventListBlock({
  section,
  lang,
  device,
  isPublishLang = true,
  data,
}: BlockRenderProps<EventListSection, VjDgtEvent>) {
  const items = data ?? [];
  const [activeIndex, setActiveIndex] = useState(0);
  const [playing, setPlaying] = useState(section.autoplay);

  const effectiveLang = isPublishLang ? lang : 'kr';
  const suffix = getLangInfo(effectiveLang).suffix;

  useEffect(() => {
    setPlaying(section.autoplay);
  }, [section.autoplay, section.id]);

  useEffect(() => {
    setActiveIndex((prev) => (items.length === 0 ? 0 : prev % items.length));
  }, [items.length]);

  useEffect(() => {
    if (!playing || items.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % items.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [playing, items.length]);

  const title = pickText(section.title, lang, isPublishLang, true);

  const getEventTitle = (ev: VjDgtEvent): string => {
    const localized = ev[`TITLE_${suffix}`];
    return (typeof localized === 'string' && localized.trim()) || ev.TITLE_KR;
  };

  const safeIndex = items.length > 0 ? activeIndex % items.length : 0;
  const current = items[safeIndex];
  const canSlide = items.length > 1;

  return (
    <SectionShell section={section} device={device}>
      <div className={`pge-pv-data-head is-${device}`}>
        <div className="pge-pv-data-head-left">
          <h2 className="pge-pv-section-title">
            <RenderText picked={title} />
          </h2>
        </div>

        <div className="pge-pv-data-head-right">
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

      {items.length === 0 || !current ? (
        <EmptyDataNotice />
      ) : (
        <div className={`pge-pv-event is-${device}`}>
          <div className="pge-pv-event-main">
            <StoredImage
              src={current.BANNER_IMAGE}
              alt={getEventTitle(current)}
              width="100%"
              height={device === 'pc' ? 360 : 200}
              className="pge-pv-event-main-img"
            />
            <div className="pge-pv-event-scrim" />

            <div className={`pge-pv-event-caption is-${device}`}>
              <h3 className="pge-pv-event-title">{getEventTitle(current)}</h3>
              <p className="pge-pv-event-period">
                {fmtPeriod(current.STDAY, current.FNSDAY)}
              </p>
            </div>

            {canSlide && (
              <>
                <button
                  type="button"
                  className="pge-pv-banner-nav is-prev"
                  aria-label="이전 이벤트"
                  onClick={() =>
                    setActiveIndex((prev) => (prev - 1 + items.length) % items.length)
                  }
                >
                  ‹
                </button>
                <button
                  type="button"
                  className="pge-pv-banner-nav is-next"
                  aria-label="다음 이벤트"
                  onClick={() => setActiveIndex((prev) => (prev + 1) % items.length)}
                >
                  ›
                </button>
              </>
            )}

            <div className={`pge-pv-banner-controls is-${device}`}>
              <span className="pge-pv-banner-counter" aria-live="polite">
                {safeIndex + 1} / {items.length}
              </span>
              {canSlide && (
                <button
                  type="button"
                  className="pge-pv-banner-playbtn"
                  onClick={() => setPlaying((p) => !p)}
                >
                  {playing ? '멈춤' : '재생'}
                </button>
              )}
            </div>
          </div>

          {device === 'pc' && (
            <div className="pge-pv-event-thumbs" role="tablist" aria-label="이벤트 목록">
              {items.map((ev, idx) => {
                const evTitle = getEventTitle(ev);
                const isActive = idx === safeIndex;
                return (
                  <button
                    key={ev.EVENTID}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    data-event-id={ev.EVENTID}
                    className={`pge-pv-event-thumb${isActive ? ' is-active' : ''}`}
                    onClick={() => setActiveIndex(idx)}
                  >
                    <div className="pge-pv-event-thumb-media">
                      <StoredImage
                        src={ev.BANNER_IMAGE}
                        alt={evTitle}
                        width="100%"
                        height={78}
                        className="pge-pv-card-img"
                      />
                    </div>
                    <div className="pge-pv-event-thumb-title" title={evTitle}>
                      {evTitle}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {device === 'mobile' && items.length > 1 && (
            <div className="pge-pv-dots" role="tablist" aria-label="이벤트 페이지">
              {items.map((ev, idx) => (
                <button
                  key={ev.EVENTID}
                  type="button"
                  aria-label={`${idx + 1}번 이벤트`}
                  aria-current={idx === safeIndex ? 'true' : undefined}
                  className={`pge-pv-dot${idx === safeIndex ? ' is-active' : ''}`}
                  onClick={() => setActiveIndex(idx)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </SectionShell>
  );
}
