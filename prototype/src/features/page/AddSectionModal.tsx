import { Button, Modal } from 'antd';
import { useEffect, useState } from 'react';
import type { BlockType } from '../../data/pageSchema';
import {
  DATA_BLOCK_DEFS,
  GENERAL_BLOCK_DEFS,
  type BlockDef,
} from './blocks/defs';

export type AddSectionModalProps = {
  open: boolean;
  onClose: () => void;
  onAdd: (type: BlockType) => void;
};

/** 회색 상자 몇 개로 블록 모양을 표현하는 간단한 도식 아이콘 */
function BlockThumb({ type }: { type: BlockType }) {
  switch (type) {
    case 'intro':
      return (
        <div className="pge-thumb pge-thumb-col pge-thumb-center" aria-hidden="true">
          <span className="pge-th-bar w-35 h-4" />
          <span className="pge-th-bar is-dark w-65 h-7" />
          <span className="pge-th-bar w-80 h-4" />
          <span className="pge-th-bar w-55 h-4" />
        </div>
      );
    case 'imageText':
      return (
        <div className="pge-thumb pge-thumb-row" aria-hidden="true">
          <div className="pge-thumb-col pge-thumb-grow">
            <span className="pge-th-bar is-dark w-80 h-6" />
            <span className="pge-th-bar w-full h-4" />
            <span className="pge-th-bar w-70 h-4" />
          </div>
          <span className="pge-th-box pge-thumb-half" />
        </div>
      );
    case 'levelCards':
      return (
        <div className="pge-thumb pge-thumb-col" aria-hidden="true">
          <span className="pge-th-bar is-dark w-45 h-5" />
          <div className="pge-thumb-row pge-thumb-grow">
            <span className="pge-th-card" />
            <span className="pge-th-card" />
            <span className="pge-th-card" />
          </div>
        </div>
      );
    case 'stepCards':
      return (
        <div className="pge-thumb pge-thumb-col" aria-hidden="true">
          <span className="pge-th-bar is-dark w-45 h-5" />
          <div className="pge-thumb-row pge-thumb-grow pge-thumb-center-v">
            <span className="pge-th-card" />
            <span className="pge-th-arrow">→</span>
            <span className="pge-th-card" />
            <span className="pge-th-arrow">→</span>
            <span className="pge-th-card" />
          </div>
        </div>
      );
    case 'iconGrid':
      return (
        <div className="pge-thumb pge-thumb-grid-4" aria-hidden="true">
          {Array.from({ length: 8 }).map((_, i) => (
            <span key={i} className="pge-th-dot-box" />
          ))}
        </div>
      );
    case 'notice':
      return (
        <div className="pge-thumb pge-thumb-center" aria-hidden="true">
          <div className="pge-th-notice">
            <span className="pge-th-bar is-dark w-45 h-5" />
            <span className="pge-th-bar w-85 h-4" />
          </div>
        </div>
      );
    case 'button':
      return (
        <div className="pge-thumb pge-thumb-center" aria-hidden="true">
          <span className="pge-th-btn-pill" />
        </div>
      );
    case 'quickLinks':
      return (
        <div className="pge-thumb pge-thumb-row pge-thumb-center-v" aria-hidden="true">
          <span className="pge-th-chip" />
          <span className="pge-th-chip" />
          <span className="pge-th-chip" />
        </div>
      );
    case 'table':
      return (
        <div className="pge-thumb pge-thumb-col" aria-hidden="true">
          <div className="pge-th-table">
            <span className="pge-th-table-row is-head" />
            <span className="pge-th-table-row" />
            <span className="pge-th-table-row" />
            <span className="pge-th-table-row" />
          </div>
        </div>
      );
    case 'cardGroup':
      return (
        <div className="pge-thumb pge-thumb-row" aria-hidden="true">
          <span className="pge-th-card" />
          <span className="pge-th-card" />
          <span className="pge-th-card" />
        </div>
      );
    case 'bannerSlide':
      return (
        <div className="pge-thumb pge-thumb-center" aria-hidden="true">
          <div className="pge-th-banner">
            <span className="pge-th-arrow">‹</span>
            <span className="pge-th-bar is-dark w-55 h-6" />
            <span className="pge-th-arrow">›</span>
          </div>
        </div>
      );
    case 'partnerList':
      return (
        <div className="pge-thumb pge-thumb-col" aria-hidden="true">
          <div className="pge-thumb-row pge-thumb-between">
            <span className="pge-th-bar is-dark w-40 h-5" />
            <span className="pge-th-bar w-25 h-4" />
          </div>
          <div className="pge-thumb-row pge-thumb-grow">
            <span className="pge-th-card" />
            <span className="pge-th-card" />
            <span className="pge-th-card" />
            <span className="pge-th-card" />
          </div>
        </div>
      );
    case 'eventList':
      return (
        <div className="pge-thumb pge-thumb-col" aria-hidden="true">
          <span className="pge-th-box pge-thumb-grow" />
          <div className="pge-thumb-row">
            <span className="pge-th-bar w-30 h-5" />
            <span className="pge-th-bar w-30 h-5" />
            <span className="pge-th-bar w-30 h-5" />
          </div>
        </div>
      );
    case 'themeList':
      return (
        <div className="pge-thumb pge-thumb-col" aria-hidden="true">
          <span className="pge-th-bar is-dark w-45 h-5" />
          <div className="pge-thumb-row pge-thumb-grow">
            <span className="pge-th-card" />
            <span className="pge-th-card" />
            <span className="pge-th-card" />
          </div>
        </div>
      );
  }
}

/**
 * PGE-02-P01 섹션 추가 팝업 (기획서 6.19절, pge.html PGE-02-P01)
 * - 일반 블록 12종 + 데이터 연결 블록 2종 카드
 * - 다시 열면 선택 초기화
 */
export function AddSectionModal({ open, onClose, onAdd }: AddSectionModalProps) {
  const [selectedType, setSelectedType] = useState<BlockType | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedType(null);
    }
  }, [open]);

  const handleConfirm = () => {
    if (!selectedType) return;
    onAdd(selectedType);
  };

  const renderCard = (def: BlockDef) => {
    const selected = selectedType === def.type;
    return (
      <button
        key={def.type}
        type="button"
        className={`pge-block-card${selected ? ' is-selected' : ''}`}
        aria-pressed={selected}
        onClick={() => setSelectedType(def.type)}
      >
        <BlockThumb type={def.type} />
        <div className="pge-block-card-name">{def.name}</div>
        <div className="pge-block-card-summary">{def.summary}</div>
      </button>
    );
  };

  return (
    <Modal
      open={open}
      title="섹션 추가"
      width={740}
      centered
      onCancel={onClose}
      footer={
        <div className="pge-modal-footer">
          <Button onClick={onClose}>취소</Button>
          <Button
            type="primary"
            disabled={!selectedType}
            onClick={handleConfirm}
          >
            추가
          </Button>
        </div>
      }
    >
      <div className="pge-block-picker">
        <div className="pge-block-group">
          <div className="pge-block-group-title">일반 블록</div>
          <div className="pge-block-grid">
            {GENERAL_BLOCK_DEFS.map(renderCard)}
          </div>
        </div>

        <div className="pge-block-group">
          <div className="pge-block-group-title">데이터 연결 블록</div>
          <div className="pge-block-grid">
            {DATA_BLOCK_DEFS.map(renderCard)}
          </div>
        </div>
      </div>
    </Modal>
  );
}
