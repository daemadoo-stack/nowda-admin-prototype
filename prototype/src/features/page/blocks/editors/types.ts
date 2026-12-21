import type { PageSection } from '../../../../data/pageSchema';
import type { LangCd } from '../../../../data/types';
import type { SectionFieldError } from '../defs';

export type BlockEditorProps<T extends PageSection> = {
  section: T;
  lang: LangCd;
  onLangChange?: (lang: LangCd) => void;
  publishLangs?: readonly LangCd[];
  disabled: boolean;
  onChange: (next: T) => void;
  allocItemId: () => string;
  getError: (fieldKey: string, lang?: LangCd | null) => string | undefined;
  errorLangs?: readonly LangCd[];
  sectionErrors?: readonly SectionFieldError[];
  errorItemIds: ReadonlySet<string>;
  forceExpand?: { itemId: string; nonce: number } | null;
};
