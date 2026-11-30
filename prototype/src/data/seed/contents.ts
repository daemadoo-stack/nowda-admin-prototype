import type { MockVjContent } from '../types';
import { CONTENT_SUFFIXES, makeVirtualAddress, makeVirtualSpotName } from './names';
import { float, type SeedSeq } from './random';

type ContentSpec = {
  type: MockVjContent['CONTENTS_TYPE'];
  count: number;
};

/** 기획서 7.6절 MOCK_VJ_CONTENTS 80건 비율 */
const CONTENT_SPECS: ContentSpec[] = [
  { type: '관광지', count: 30 },
  { type: '음식점', count: 20 },
  { type: '카페', count: 10 },
  { type: '쇼핑', count: 10 },
  { type: '숙박', count: 5 },
  { type: '테마여행', count: 5 },
];

export function buildContentsSeed(rng: () => number, seq: SeedSeq): MockVjContent[] {
  const rows: MockVjContent[] = [];
  const usedNames = new Set<string>();
  let idx = 0;

  for (const spec of CONTENT_SPECS) {
    const suffixes = CONTENT_SUFFIXES[spec.type];
    for (let i = 0; i < spec.count; i++) {
      const { title, city } = makeVirtualSpotName(rng, suffixes, usedNames, idx);
      rows.push({
        CONTENTSID: seq.next('CNTS_', 15),
        TITLE_KR: title,
        CONTENTS_TYPE: spec.type,
        ADDRESS: makeVirtualAddress(rng, city),
        LATITUDE: float(rng, 33.2, 33.56, 6),
        LONGITUDE: float(rng, 126.15, 126.95, 6),
        THUMBNAIL: `/dummy/content-${(idx % 6) + 1}.svg`,
      });
      idx += 1;
    }
  }

  return rows;
}
