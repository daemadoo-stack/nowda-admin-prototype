import { Tag } from 'antd';
import type { ReactNode } from 'react';

export type PagePanelProps = {
  title: string;
  privacy?: boolean;
  extra?: ReactNode;
  children: ReactNode;
};

/**
 * 파란 제목줄(#2d8fd5, 흰 글자) + 흰 본문 공통 패널 (기획서 4.6절, CMN-02 #13)
 */
export function PagePanel({ title, privacy = false, extra, children }: PagePanelProps) {
  return (
    <section className="page-panel">
      <header className="page-panel-head">
        <div className="page-panel-title-wrap">
          <h2 className="page-panel-title">{title}</h2>
          {privacy && (
            <Tag className="page-panel-privacy-tag">내부망 전용 · 개인정보</Tag>
          )}
        </div>
        {extra && <div className="page-panel-extra">{extra}</div>}
      </header>
      <div className="page-panel-body">{children}</div>
    </section>
  );
}
