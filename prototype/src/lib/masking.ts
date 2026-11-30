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

/**
 * 회원 이름 마스킹 (기획서 4.5절, CR-14)
 * - 2자: '홍*'
 * - 3자: '홍*동'
 * - 4자 이상: 첫·끝 글자만 남기고 가운데 전부 '*' ('남궁민수' → '남**수')
 * - 영문 이름: 단어마다 첫 글자만 남김 ('Emily Carter' → 'E**** C*****')
 * - '-'나 빈 값은 그대로
 */
export function maskName(name: string | null | undefined): string {
  if (name == null) return '';
  const trimmed = name.trim();
  if (!trimmed || trimmed === '-') return trimmed;

  const isLatinName = /[A-Za-z]/.test(trimmed) && !/[가-힣]/.test(trimmed);
  if (isLatinName) {
    return trimmed
      .split(/\s+/)
      .map((word) => {
        const chars = Array.from(word);
        if (chars.length <= 1) return word;
        return `${chars[0]}${'*'.repeat(chars.length - 1)}`;
      })
      .join(' ');
  }

  const chars = Array.from(trimmed);
  if (chars.length === 1) return chars[0];
  if (chars.length === 2) return `${chars[0]}*`;
  return `${chars[0]}${'*'.repeat(chars.length - 2)}${chars[chars.length - 1]}`;
}

/**
 * 연락처 마스킹 (기획서 4.5절, CR-14)
 * - '010-0123-4567' → '010-****-4567'
 * - '-'나 빈 값은 그대로
 */
export function maskPhone(phone: string | null | undefined): string {
  if (phone == null) return '';
  const trimmed = phone.trim();
  if (!trimmed || trimmed === '-') return trimmed;

  const parts = trimmed.split('-');
  if (parts.length === 3) {
    return `${parts[0]}-${'*'.repeat(parts[1].length)}-${parts[2]}`;
  }

  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 11) {
    return `${digits.slice(0, 3)}-****-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-***-${digits.slice(6)}`;
  }

  const chars = Array.from(trimmed);
  if (chars.length <= 4) return '*'.repeat(chars.length);
  return `${chars.slice(0, 2).join('')}${'*'.repeat(chars.length - 4)}${chars.slice(-2).join('')}`;
}
