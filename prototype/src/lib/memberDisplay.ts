import { ERASED, WITHDRAWN_NAME, type VjDgtRgdId } from '../data/types';
import { fmtDateTime, fmtNation } from './format';
import { maskName, maskPhone } from './masking';

export { ERASED, WITHDRAWN_NAME };

export type MemberDisplayCells = {
  withdrawn: boolean;
  name: string;
  memberType: '내국인' | '외국인';
  birthyear: string;
  gender: string;
  mobile: string;
  nation: string;
  region: string;
  marketingAgree: string;
  marketingAgreedAt: string;
  marketingPopup: string;
  status: '정상' | '탈퇴';
  withdrawnAt: string;
  createdAt: string;
};

/**
 * 탈퇴 회원 여부 판단 (기획서 1.6 Q-SYS-22·23, 7.9절, T22)
 * - WITHDRAWN_AT 값이 있으면 탈퇴 회원이다.
 */
export function isWithdrawn(member: VjDgtRgdId | null | undefined): boolean {
  return Boolean(member && member.WITHDRAWN_AT);
}

/**
 * 회원 표시 이름 (기획서 4.6·6.4·6.5절, T22)
 * - 회원이 없으면 '-'
 * - 탈퇴 회원이면 '탈퇴회원'(마스킹하지 않음)
 * - 정상 회원이면 maskName(member.NAME), 비어 있으면 '-'
 */
export function displayMemberName(member: VjDgtRgdId | null | undefined): string {
  if (!member) return '-';
  if (isWithdrawn(member)) return WITHDRAWN_NAME;
  return maskName(member.NAME) || '-';
}

/**
 * 발급 회원 표·엑셀(MEM-01)과 회원 개인정보 팝업(CMN-P03)의 공통 회원 표시 값 (기획서 4.7·6.4·7.9절, T22·T09)
 * - 탈퇴 회원은 저장값('탈퇴회원'·'*')을 마스킹·변환 함수(maskName·maskPhone·성별 남/여·국가명 변환)에
 *   넣지 않고 그대로 보인다. 빈 값(null·'')은 '*'로 채우지 않고 목록 공통 표기 '-'로 보인다.
 * - 탈퇴 회원의 마케팅 동의·변경일은 '-'(저장값 null), 활동 기록(회원 구분·레벨·유입경로·인증회차·포인트·등록일자·회원키)은 그대로 유지한다.
 */
export function memberCells(member: VjDgtRgdId): MemberDisplayCells {
  const withdrawn = isWithdrawn(member);
  const isForeign = member.FRGN_YN === 'Y';
  const memberType: '내국인' | '외국인' = isForeign ? '외국인' : '내국인';
  const createdAt = fmtDateTime(member.CREATED);

  if (withdrawn) {
    return {
      withdrawn: true,
      name: WITHDRAWN_NAME,
      memberType,
      birthyear: member.BIRTHYEAR || '-',
      gender: member.GENDER || '-',
      mobile: member.MOBILE || '-',
      nation: member.NATION || '-',
      region: member.REGION || '-',
      marketingAgree: '-',
      marketingAgreedAt: '-',
      marketingPopup: '-',
      status: '탈퇴',
      withdrawnAt: fmtDateTime(member.WITHDRAWN_AT),
      createdAt,
    };
  }

  const genderLabel =
    member.GENDER === 'M' ? '남' : member.GENDER === 'F' ? '여' : '-';

  const marketingPopup = !member.MARKETING_AGREE
    ? '미응답'
    : member.MARKETING_AGREED_AT
      ? `${member.MARKETING_AGREE} (변경일 ${fmtDateTime(member.MARKETING_AGREED_AT)})`
      : member.MARKETING_AGREE;

  return {
    withdrawn: false,
    name: maskName(member.NAME) || '-',
    memberType,
    birthyear: member.BIRTHYEAR || '-',
    gender: genderLabel,
    mobile: member.MOBILE ? maskPhone(member.MOBILE) : '-',
    nation: fmtNation(member.NATION, isForeign),
    region: member.REGION || '-',
    marketingAgree: member.MARKETING_AGREE ?? '-',
    marketingAgreedAt: fmtDateTime(member.MARKETING_AGREED_AT),
    marketingPopup,
    status: '정상',
    withdrawnAt: '-',
    createdAt,
  };
}

/**
 * 다른 테이블의 이름 스냅샷 표시 (기획서 4.5 '탈퇴 회원 표시', 4.6절, PTN-05·BDG-03)
 * - null·빈 값이면 '-'
 * - '탈퇴회원'(WITHDRAWN_NAME)이면 마스킹하지 않고 그대로
 * - 그 외에는 maskName 적용
 */
export function displaySnapshotName(name: string | null | undefined): string {
  if (name == null) return '-';
  const trimmed = name.trim();
  if (!trimmed) return '-';
  if (trimmed === WITHDRAWN_NAME) return WITHDRAWN_NAME;
  return maskName(trimmed) || '-';
}

/**
 * 다른 테이블의 연락처 스냅샷 표시 (기획서 4.5 '탈퇴 회원 표시', 4.6절, BDG-03)
 * - null·빈 값이면 '-'
 * - '*'(ERASED)이면 마스킹하지 않고 그대로
 * - 그 외에는 maskPhone 적용
 */
export function displaySnapshotPhone(phone: string | null | undefined): string {
  if (phone == null) return '-';
  const trimmed = phone.trim();
  if (!trimmed) return '-';
  if (trimmed === ERASED) return ERASED;
  return maskPhone(trimmed) || '-';
}
