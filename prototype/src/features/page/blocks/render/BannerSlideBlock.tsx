import { useEffect, useState } from 'react';
import { StoredImage } from '../../../../components/StoredImage';
import type { BannerSlideSection } from '../../../../data/pageSchema';
import type { VjDgtBanner } from '../../../../data/types';
import {
  EmptyDataNotice,
  SectionShell,
  type BlockRenderProps,
} from './common';

/**
 * 배너 슬라이드 (bannerSlide):
 * - 폭 전체 16:6 이미지 + 아래 왼쪽 배너명·서브타이틀
 * - 좌우 '‹' '›' 버튼과 '1 / n', autoplay면 intervalSec마다 다음으로, '멈춤'/'재생' 버튼
 * - 데이터 0건이면 회색 점선 안내 상자
 */
export function BannerSlideBlock({
  section,
  device,
  data,
}: BlockRenderProps<BannerSlideSection, VjDgtBanner>) {
  const items = data ?? [];
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(section.autoplay);

  useEffect(() => {
    setPlaying(section.autoplay);
  }, [section.autoplay, section.id]);

  useEffect(() => {
    setIndex((prev) => (items.length === 0 ? 0 : prev % items.length));
  }, [items.length]);

  useEffect(() => {
    if (!playing || items.length <= 1) return;
    const sec = Math.max(3, section.intervalSec || 5);
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % items.length);
    }, sec * 1000);
    return () => window.clearInterval(timer);
  }, [playing, section.intervalSec, items.length]);

  if (items.length === 0) {
    return (
      <SectionShell section={section} device={device}>
        <EmptyDataNotice />
      </SectionShell>
    );
  }

  const safeIndex = index % items.length;
  const current = items[safeIndex];
  const canSlide = items.length > 1;

  const goPrev = () => {
    if (!canSlide) return;
    setIndex((prev) => (prev - 1 + items.length) % items.length);
  };

  const goNext = () => {
    if (!canSlide) return;
    setIndex((prev) => (prev + 1) % items.length);
  };

  return (
    <SectionShell section={section} device={device} fullBleed>
      <div className={`pge-pv-banner is-${device}`}>
        <div className="pge-pv-banner-stage">
          <StoredImage
            src={current.BANNER_IMAGE}
            alt={current.BANNER_NAME}
            width="100%"
            height="100%"
            className="pge-pv-banner-img"
          />
          <div className="pge-pv-banner-scrim" />

          <div className={`pge-pv-banner-caption is-${device}`}>
            <h2 className="pge-pv-banner-title">{current.BANNER_NAME}</h2>
            {current.BANNER_SUBTITLE && (
              <p className="pge-pv-banner-subtitle">
                {current.BANNER_SUBTITLE}
              </p>
            )}
          </div>

          <button
            type="button"
            className="pge-pv-banner-nav is-prev"
            aria-label="이전 배너"
            disabled={!canSlide}
            onClick={goPrev}
          >
            ‹
          </button>
          <button
            type="button"
            className="pge-pv-banner-nav is-next"
            aria-label="다음 배너"
            disabled={!canSlide}
            onClick={goNext}
          >
            ›
          </button>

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
      </div>
    </SectionShell>
  );
}
