/**
 * 공통 검증·오류 문구 유틸 (기획서 4.5절 R-01·R-02·R-08, D-18 CR-32)
 */

function getLastHangulJongseong(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const code = trimmed.charCodeAt(trimmed.length - 1);
  if (code >= 0xac00 && code <= 0xd7a3) {
    return (code - 0xac00) % 28;
  }
  return null;
}

/** 끝 글자 받침 여부에 따라 '을'/'를' 반환 (한글이 아니면 '를') */
function eulReul(label: string): '을' | '를' {
  const jong = getLastHangulJongseong(label);
  return jong != null && jong !== 0 ? '을' : '를';
}

/** 끝 글자 받침 여부에 따라 '은'/'는' 반환 (한글이 아니면 '는') */
function eunNeun(label: string): '은' | '는' {
  const jong = getLastHangulJongseong(label);
  return jong != null && jong !== 0 ? '은' : '는';
}

/** 끝 글자 받침 여부에 따라 '으로'/'로' 반환 (받침 없음·ㄹ 받침·비한글은 '로') */
function euroRo(rule: string): '으로' | '로' {
  const jong = getLastHangulJongseong(rule);
  if (jong == null || jong === 0 || jong === 8) {
    return '로';
  }
  return '으로';
}

export type RequiredMsgKind = 'input' | 'select' | 'file';

/**
 * 필수 누락 문구 (R-01, CR-21)
 * - input: "{label}을(를) 입력하세요."
 * - select: "{label}을(를) 선택하세요."
 * - file: "{label}을(를) 등록하세요."
 */
export function requiredMsg(label: string, kind: RequiredMsgKind): string {
  const verb =
    kind === 'input'
      ? '입력하세요'
      : kind === 'select'
        ? '선택하세요'
        : '등록하세요';
  return `${label}${eulReul(label)} ${verb}.`;
}

/** 링크 형식 오류 문구 (R-02, CR-22) */
export const LINK_FORMAT_MSG = '링크는 http:// 또는 https://로 시작해야 합니다.';

/** 값이 http:// 또는 https://로 시작하는지 확인 (R-02) */
export function isHttpUrl(v: string | null | undefined): boolean {
  if (!v) return false;
  return /^https?:\/\//i.test(v.trim());
}

/** 선택 입력 기간 한쪽만 입력했을 때 문구 (R-08, CR-28) */
export const PERIOD_PAIR_MSG = '시작일과 종료일을 함께 입력하세요.';

/**
 * 형식 오류 문구 (D-18, CR-32)
 * "{label}은(는) {rule}(으)로 입력하세요."
 */
export function formatMsg(label: string, rule: string): string {
  return `${label}${eunNeun(label)} ${rule}${euroRo(rule)} 입력하세요.`;
}

/**
 * 중복 오류 문구 (D-18, CR-32)
 * "이미 있는 {label}입니다."
 */
export function dupMsg(label: string): string {
  return `이미 있는 ${label}입니다.`;
}
