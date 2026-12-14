/**
 * 통계 화면용 국가명 상수 및 표시 도우미 (기획서 6.22.1 S-12, T43)
 * - 화면 표시는 '코드 (국가명)' 형식 (예: 'KR (대한민국)', 'US (미국)')
 * - 상수에 없는 코드는 코드만 반환
 * - 탈퇴 회원('*' 또는 '탈퇴회원')은 '탈퇴회원'
 */
export const STAT_NATIONS: Record<string, string> = {
  KR: '대한민국',
  US: '미국',
  JP: '일본',
  CN: '중국',
  TW: '대만',
  HK: '홍콩',
  SG: '싱가포르',
  VN: '베트남',
  TH: '태국',
  FR: '프랑스',
  DE: '독일',
};

/**
 * 국가 코드를 통계 표시 문자열('코드 (국가명)')로 변환한다.
 * - '*' 또는 '탈퇴회원' → '탈퇴회원'
 * - 빈 값 또는 '미상' → '미상'
 * - 상수에 있으면 'KR (대한민국)', 없으면 코드 그대로
 */
export function formatStatNation(code: string | null | undefined): string {
  if (!code) return '미상';
  const trimmed = code.trim();
  if (!trimmed || trimmed === '미상') return '미상';
  if (trimmed === '*' || trimmed === '탈퇴회원') return '탈퇴회원';

  const upper = trimmed.toUpperCase();
  const krName = STAT_NATIONS[upper];
  return krName ? `${upper} (${krName})` : upper;
}
