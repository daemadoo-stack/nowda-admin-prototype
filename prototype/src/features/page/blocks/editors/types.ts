import type { PageSection } from '../../../../data/pageSchema';
import type { LangCd } from '../../../../data/types';

export type BlockEditorProps<T extends PageSection> = {
  section: T;
  lang: LangCd;
  disabled: boolean;
  onChange: (next: T) => void;
  allocItemId: () => string;
  getError: (fieldKey: string, lang?: LangCd | null) => string | undefined;
  errorItemIds: ReadonlySet<string>;
  forceExpand?: { itemId: string; nonce: number } | null;
};
