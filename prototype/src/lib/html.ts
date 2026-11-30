/**
 * 웹 에디터 HTML이 비어 있는지 판별 (기획서 4.6절)
 * - 태그를 지운 글자가 공백뿐이고 img·table이 없으면 true
 */
export function isEditorEmpty(html: string | null | undefined): boolean {
  if (!html) return true;
  if (/<img\b/i.test(html) || /<table\b/i.test(html)) {
    return false;
  }
  const text = html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\u200B/g, '')
    .trim();
  return text.length === 0;
}
