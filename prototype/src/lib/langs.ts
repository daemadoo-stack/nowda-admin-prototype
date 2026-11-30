import type { LangCd, LangSuffix } from '../data/types';

export type LangTab = 'KO' | 'EN' | 'JP' | 'ZH_CN' | 'ZH_TW';

export type LangInfo = {
  code: LangCd;
  suffix: LangSuffix;
  tab: LangTab;
  name: string;
};

/** 운영 5개 언어 목록 (말레이시아어 제외 — 기획서 4.6절·CR-17) */
export const LANGS: readonly LangInfo[] = [
  { code: 'kr', suffix: 'KR', tab: 'KO', name: '한국어' },
  { code: 'en', suffix: 'EN', tab: 'EN', name: '영어' },
  { code: 'jp', suffix: 'JP', tab: 'JP', name: '일어' },
  { code: 'cn', suffix: 'CN', tab: 'ZH_CN', name: '중국어_간체' },
  { code: 'zh', suffix: 'ZH', tab: 'ZH_TW', name: '중국어_번체' },
] as const;

export function getLangInfo(code: LangCd): LangInfo {
  return LANGS.find((l) => l.code === code) ?? LANGS[0];
}
