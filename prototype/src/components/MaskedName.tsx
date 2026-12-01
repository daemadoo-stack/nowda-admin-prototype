import { useState } from 'react';
import { maskName } from '../lib/masking';
import { WITHDRAWN_NAME } from '../lib/memberDisplay';
import { MemberInfoModal } from './MemberInfoModal';

export type MaskedNameProps = {
  name?: string | null;
  memberId?: string | null;
  withdrawn?: boolean;
};

/**
 * 마스킹 이름 표시 부품 (기획서 4.5절 CR-14, 4.6절, T22)
 * - withdrawn이 true면 '탈퇴회원'을 마스킹 없이 일반 글자로 표시하고 memberId가 있어도 링크를 걸지 않는다.
 * - memberId가 있으면 파란 링크 버튼으로 표시하고 누르면 CMN-P03 팝업을 연다.
 * - memberId가 없으면 일반 글자(링크 없음)로 표시한다.
 */
export function MaskedName({ name, memberId, withdrawn = false }: MaskedNameProps) {
  const [open, setOpen] = useState(false);

  if (withdrawn) {
    return <span>{WITHDRAWN_NAME}</span>;
  }

  const masked = name ? maskName(name) : '';
  const display = masked || '-';

  if (!memberId) {
    return <span>{display}</span>;
  }

  return (
    <>
      <button
        type="button"
        className="masked-name-link"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
      >
        {display}
      </button>
      {open && (
        <MemberInfoModal
          memberId={memberId}
          open={open}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
