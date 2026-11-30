import type { ReactNode } from 'react';

export type FormFooterProps = {
  left?: ReactNode;
  children: ReactNode;
};

/**
 * 폼 아래 버튼 줄 (기획서 4.5절 R-04, 4.6절)
 * - left([삭제] 등)는 왼쪽 끝, children([취소] [저장])은 오른쪽 끝
 */
export function FormFooter({ left, children }: FormFooterProps) {
  return (
    <div className="form-footer">
      <div className="form-footer-left">{left}</div>
      <div className="form-footer-right">{children}</div>
    </div>
  );
}
