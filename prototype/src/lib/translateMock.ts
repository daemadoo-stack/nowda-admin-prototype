import type { LangCd } from '../data/types';
import { isEditorEmpty } from './html';
import { getLangInfo } from './langs';

const MOCK_TRANSLATE_DELAY_MS = 600;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/**
 * 모의 자동 번역 - 일반 텍스트 (기획서 4.7절)
 * - 0.6초 뒤 `[EN] ${text}` 형식 반환 (탭 이름 EN·JP·ZH_CN·ZH_TW)
 * - 빈 값은 그대로 반환
 */
export async function mockTranslate(
  text: string | null | undefined,
  lang: LangCd
): Promise<string> {
  if (!text || !text.trim()) {
    return text ?? '';
  }
  await delay(MOCK_TRANSLATE_DELAY_MS);
  const { tab } = getLangInfo(lang);
  return `[${tab}] ${text}`;
}

/**
 * 모의 자동 번역 - HTML (기획서 4.7절)
 * - 0.6초 뒤 `<p>[EN 모의 번역]</p>` + html 반환
 * - 빈 HTML은 그대로 반환
 */
export async function mockTranslateHtml(
  html: string | null | undefined,
  lang: LangCd
): Promise<string> {
  if (isEditorEmpty(html)) {
    return '';
  }
  await delay(MOCK_TRANSLATE_DELAY_MS);
  const { tab } = getLangInfo(lang);
  return `<p>[${tab} 모의 번역]</p>${html}`;
}
