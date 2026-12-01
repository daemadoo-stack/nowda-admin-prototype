import { Alert, Button, Modal, Radio, Select } from 'antd';
import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import type { PageData } from '../../data/pageSchema';
import type { LangCd } from '../../data/types';
import { LANGS } from '../../lib/langs';
import type { PreviewDevice } from './blocks/render/common';
import { PageRenderer } from './blocks/render/PageRenderer';

const PC_CANVAS_WIDTH = 1280;

export type PreviewModalProps = {
  open: boolean;
  data: PageData | null;
  targetLabel: string;
  onClose: () => void;
};

/**
 * PGE-02-P02 미리보기 팝업 (PC · 모바일, 기획서 6.19절, pge.html PGE-02-P02, T20 §2)
 * - 데이터를 바꾸지 않음. 조회 권한이면 열 수 있음(삭제된 페이지 포함).
 */
export function PreviewModal({
  open,
  data,
  targetLabel,
  onClose,
}: PreviewModalProps) {
  const langSelectId = useId();
  const [device, setDevice] = useState<PreviewDevice>('pc');
  const [lang, setLang] = useState<LangCd>('kr');

  const [vpEl, setVpEl] = useState<HTMLDivElement | null>(null);
  const [canvasEl, setCanvasEl] = useState<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState<number>(1080);
  const [pcCanvasHeight, setPcCanvasHeight] = useState<number>(800);

  // 열릴 때마다 기본값(PC · 한국어)으로 초기화
  useEffect(() => {
    if (open) {
      setDevice('pc');
      setLang('kr');
    }
  }, [open]);

  const measurePc = useCallback(() => {
    if (vpEl && vpEl.clientWidth > 0) {
      // 좌우 패딩(16px * 2)을 제외한 가용 폭
      const innerW = Math.max(320, vpEl.clientWidth - 32);
      setViewportWidth(innerW);
    }
    if (canvasEl && canvasEl.scrollHeight > 0) {
      setPcCanvasHeight(Math.max(240, canvasEl.scrollHeight));
    }
  }, [vpEl, canvasEl]);

  // PC 미리보기 폭·높이 측정 (1280px 캔버스를 팝업 폭에 맞게 scale)
  useEffect(() => {
    if (!open || device !== 'pc' || !vpEl || !canvasEl) return;

    measurePc();
    const rafId = window.requestAnimationFrame(measurePc);
    const ro = new ResizeObserver(() => measurePc());
    ro.observe(vpEl);
    ro.observe(canvasEl);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [open, device, lang, data, vpEl, canvasEl, measurePc]);

  const publishLangs = useMemo(() => new Set<LangCd>(data?.langs ?? ['kr']), [data]);
  const isPublishLang = publishLangs.has(lang);

  const langOptions = useMemo(
    () =>
      LANGS.map((l) => {
        const published = publishLangs.has(l.code);
        return {
          value: l.code,
          label: published
            ? `${l.tab} · ${l.name}`
            : `${l.tab} · ${l.name} (게시 안 함)`,
        };
      }),
    [publishLangs]
  );

  const pcScale = Math.min(1, viewportWidth / PC_CANVAS_WIDTH);
  const scaledPcWidth = Math.round(PC_CANVAS_WIDTH * pcScale);
  const scaledPcHeight = Math.ceil(pcCanvasHeight * pcScale);

  return (
    <Modal
      open={open}
      title="미리보기"
      width={1160}
      style={{ top: 20, maxWidth: 'calc(100vw - 32px)' }}
      destroyOnHidden
      afterOpenChange={(visible) => {
        if (visible && device === 'pc') {
          measurePc();
        }
      }}
      onCancel={onClose}
      footer={
        <div className="pge-modal-footer">
          <Button onClick={onClose}>닫기</Button>
        </div>
      }
    >
      <div className="pge-preview-modal-body">
        {/* 상단 도구 줄: 기기 · 언어 · 대상 */}
        <div className="pge-preview-controls">
          <Radio.Group
            aria-label="미리보기 기기"
            optionType="button"
            buttonStyle="solid"
            value={device}
            onChange={(e) => setDevice(e.target.value as PreviewDevice)}
            options={[
              { label: 'PC', value: 'pc' },
              { label: '모바일', value: 'mobile' },
            ]}
          />

          <div className="pge-preview-lang-group">
            <label htmlFor={langSelectId} className="pge-preview-lang-label">
              언어
            </label>
            <Select<LangCd>
              id={langSelectId}
              aria-label="미리보기 언어"
              value={lang}
              options={langOptions}
              onChange={(val) => setLang(val)}
              style={{ width: 224 }}
            />
          </div>

          <span className="pge-preview-target">{targetLabel}</span>
        </div>

        {/* 게시 언어가 아닐 때 노란 안내 */}
        {data && !isPublishLang && (
          <Alert
            type="warning"
            showIcon
            message="이 언어는 게시 언어가 아닙니다. 사용자 페이지에서는 국문 페이지로 연결됩니다."
          />
        )}

        {/* 미리보기 틀 (PC 1280px scale / 모바일 375px 가운데) */}
        <div
          ref={setVpEl}
          className={`pge-preview-viewport is-${device}`}
          data-preview-frame-device={device}
        >
          {data &&
            (device === 'pc' ? (
              <div
                className="pge-preview-pc-outer"
                style={{ width: scaledPcWidth, height: scaledPcHeight }}
              >
                <div
                  ref={setCanvasEl}
                  className="pge-preview-pc-canvas"
                  style={{
                    width: PC_CANVAS_WIDTH,
                    transform: `scale(${pcScale})`,
                    transformOrigin: 'top left',
                  }}
                >
                  <PageRenderer data={data} lang={lang} device="pc" />
                </div>
              </div>
            ) : (
              <div className="pge-preview-mobile-shell">
                <div className="pge-preview-mobile-canvas">
                  <PageRenderer data={data} lang={lang} device="mobile" />
                </div>
              </div>
            ))}
        </div>

        <p className="pge-preview-footnote">
          프로토타입 미리보기입니다. 실제 사용자 페이지 디자인은 2027 개발 때 현행
          화면에 맞춰 블록 템플릿으로 만듭니다.
        </p>
      </div>
    </Modal>
  );
}
