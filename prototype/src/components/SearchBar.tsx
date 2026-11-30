import type { ReactNode } from 'react';

export type SearchBarProps = {
  children: ReactNode;
  className?: string;
};

export type SearchItemProps = {
  label?: string;
  children: ReactNode;
  className?: string;
};

/**
 * 검색 조건 줄 (오른쪽 정렬, 항목 사이 세로 구분선, 줄바꿈 허용 — 기획서 4.6절)
 */
export function SearchBar({ children, className }: SearchBarProps) {
  return (
    <div className={className ? `search-bar ${className}` : 'search-bar'}>
      {children}
    </div>
  );
}

/**
 * 검색 조건 개별 항목 (굵은 라벨 + 입력 — 기획서 4.6절)
 */
export function SearchItem({ label, children, className }: SearchItemProps) {
  return (
    <div className={className ? `search-item ${className}` : 'search-item'}>
      {label ? <span className="search-item-label">{label}</span> : null}
      <div className="search-item-control">{children}</div>
    </div>
  );
}
