import type { ReactNode } from 'react';
import { fmtNumber } from '../../lib/format';

export type SplitListLayoutProps = {
  /** 좌측 목록 위 버튼 줄 ([추가], [순서적용]). 수정 권한이 없으면 생략 */
  leftActions?: ReactNode;
  /** 좌측 현재 검색 결과 건수 ('총 n건') */
  totalCount: number;
  /** 좌측 카드 목록 (SortableList) */
  list: ReactNode;
  /** 우측 상세 영역 (빈 상태 안내 또는 폼) */
  detail: ReactNode;
  listAriaLabel?: string;
  detailAriaLabel?: string;
};

/**
 * 좌측 카드 목록(약 40%) + 우측 상세 폼(약 60%) 공통 배치 (MAIN-01, MAIN-02)
 */
export function SplitListLayout({
  leftActions,
  totalCount,
  list,
  detail,
  listAriaLabel = '카드 목록',
  detailAriaLabel = '상세 정보',
}: SplitListLayoutProps) {
  return (
    <div className="split-list-layout">
      <section className="split-list-pane" aria-label={listAriaLabel}>
        {leftActions && <div className="split-list-actions">{leftActions}</div>}
        <div className="split-list-total">
          총 <strong>{fmtNumber(totalCount)}</strong>건
        </div>
        <div className="split-list-body">{list}</div>
      </section>

      <section className="split-detail-pane" aria-label={detailAriaLabel}>
        {detail}
      </section>
    </div>
  );
}

export type SplitDetailEmptyProps = {
  message: string;
};

/** 우측 상세가 비어 있을 때 표시하는 안내 상자 */
export function SplitDetailEmpty({ message }: SplitDetailEmptyProps) {
  return <div className="split-detail-empty">{message}</div>;
}
