import { useCallback } from 'react';

export type PartnerLinkProps = {
  /** 표시할 제휴처 표시명 */
  name: string;
  /** 누르면 필터 ①-9(제휴처명)에 이름 전체를 넣는 콜백 */
  onSelect: (partnerName: string) => void;
  /** 클릭 시 화면 맨 위로 스크롤 여부 (기본 true) */
  scrollToTop?: boolean;
  /** true이면 링크 없이 일반 텍스트로만 표시 (C15 인증 없는 곳 등) */
  disabled?: boolean;
  className?: string;
};

/**
 * STA-01 표 안 제휴처명 링크 (기획서 6.22.2절 '제휴처명 링크', T45·T46·T47 공용)
 * - 클릭하면 필터 ①-9(제휴처명)에 그 이름 전체를 채우고 화면 맨 위로 스크롤한다.
 */
export function PartnerLink({
  name,
  onSelect,
  scrollToTop = true,
  disabled = false,
  className,
}: PartnerLinkProps) {
  const handleClick = useCallback(() => {
    onSelect(name);
    if (scrollToTop) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [name, onSelect, scrollToTop]);

  if (disabled) {
    return <span className={className}>{name}</span>;
  }

  return (
    <button
      type="button"
      className={`sta-partner-link${className ? ` ${className}` : ''}`}
      title={`"${name}"만 필터로 보기`}
      onClick={handleClick}
    >
      {name}
    </button>
  );
}
