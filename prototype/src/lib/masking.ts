/**
 * 관리자 이메일 마스킹 (CR-34, D-16, D-18)
 * - @ 앞 2자만 남기고 나머지는 같은 수의 '*' (예: admin@example.go.kr → ad***@example.go.kr)
 * - @ 앞이 2자 이하이면 첫 글자만 남기고 나머지 '*' (예: ab@example.go.kr → a*@example.go.kr)
 * - 값이 없으면 '-'
 */
export function maskEmail(email: string | null | undefined): string {
  if (!email || !email.trim()) return '-';
  const trimmed = email.trim();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 0) return '-';
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx);
  if (local.length <= 2) {
    return `${local[0]}${'*'.repeat(local.length - 1)}${domain}`;
  }
  return `${local.slice(0, 2)}${'*'.repeat(local.length - 2)}${domain}`;
}
