import {
  partnerDisplayName,
  partnerShowsContentNameBadge,
  type ContentsLookup,
} from '../data/selectors';
import type { VjDgtPartner } from '../data/types';

interface PartnerNameTextProps {
  partner: VjDgtPartner | null | undefined;
  contentsMap: ContentsLookup;
  /** 제휴처 사용여부 N이면 뒤에 회색 '(사용 안 함)'을 붙인다 */
  inactive?: boolean;
}

/**
 * 제휴처 표시명(기획서 4.7절) 표시 부품. 표시명이 연결 콘텐츠명이면 회색 '(콘텐츠명)',
 * inactive면 회색 '(사용 안 함)'을 뒤에 붙인다(D-29⑤).
 * 화면 표시 전용이다 — 검색·정렬·엑셀·검색 조건 문자열은 partnerDisplayName을 쓴다.
 */
export function PartnerNameText({
  partner,
  contentsMap,
  inactive,
}: PartnerNameTextProps) {
  return (
    <span>
      {partnerDisplayName(partner, contentsMap)}
      {partnerShowsContentNameBadge(partner, contentsMap) && (
        <span className="partner-content-name-badge"> (콘텐츠명)</span>
      )}
      {inactive && (
        <span className="coupon-partner-inactive"> (사용 안 함)</span>
      )}
    </span>
  );
}
