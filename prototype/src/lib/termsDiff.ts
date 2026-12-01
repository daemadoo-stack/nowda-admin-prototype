export type DiffKind = 'same' | 'changed' | 'added' | 'removed';

export type DiffBlockRow = {
  kind: DiffKind;
  left: string | null;
  right: string | null;
};

const SINGLE_BLOCK_TAGS = new Set([
  'P',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'BLOCKQUOTE',
  'PRE',
]);

const LIST_TAGS = new Set(['UL', 'OL']);

const CONTAINER_TAGS = new Set([
  'DIV',
  'SECTION',
  'ARTICLE',
  'MAIN',
  'HEADER',
  'FOOTER',
  'ASIDE',
  'FIGURE',
]);

function normalizeText(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .replace(/\u00a0/g, ' ')
    .replace(/\u200b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractElementText(el: Element): string {
  // <br>을 공백으로 취급해 인접 텍스트가 붙지 않도록 처리
  const parts: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push(node.textContent ?? '');
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const childEl = node as Element;
      if (childEl.tagName === 'BR') {
        parts.push(' ');
      } else {
        for (const child of Array.from(childEl.childNodes)) {
          walk(child);
        }
      }
    }
  };
  walk(el);
  return normalizeText(parts.join(''));
}

function collectListItems(listEl: Element, out: string[]): void {
  for (const child of Array.from(listEl.children)) {
    if (child.tagName === 'LI') {
      const ownParts: string[] = [];
      const nestedLists: Element[] = [];

      for (const node of Array.from(child.childNodes)) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          const el = node as Element;
          if (LIST_TAGS.has(el.tagName)) {
            nestedLists.push(el);
            continue;
          }
          if (el.tagName === 'BR') {
            ownParts.push(' ');
          } else {
            const sub = extractElementText(el);
            if (sub) ownParts.push(sub);
          }
        } else if (node.nodeType === Node.TEXT_NODE) {
          ownParts.push(node.textContent ?? '');
        }
      }

      const ownText = normalizeText(ownParts.join(' '));
      if (ownText) out.push(ownText);

      for (const nested of nestedLists) {
        collectListItems(nested, out);
      }
    } else if (LIST_TAGS.has(child.tagName)) {
      collectListItems(child, out);
    }
  }
}

function collectTableRows(tableEl: Element, out: string[]): void {
  const rows = tableEl.querySelectorAll('tr');
  for (const tr of Array.from(rows)) {
    const cells = Array.from(tr.children).filter(
      (c) => c.tagName === 'TH' || c.tagName === 'TD'
    );
    const line =
      cells.length > 0
        ? normalizeText(cells.map((c) => extractElementText(c)).filter(Boolean).join(' '))
        : extractElementText(tr);
    if (line) out.push(line);
  }
}

function collectBlocksFromNodeList(nodes: NodeListOf<ChildNode>, out: string[]): void {
  let inlineBuf: string[] = [];

  const flushInline = () => {
    if (inlineBuf.length === 0) return;
    const text = normalizeText(inlineBuf.join(' '));
    if (text) out.push(text);
    inlineBuf = [];
  };

  for (const node of Array.from(nodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      const t = normalizeText(node.textContent);
      if (t) inlineBuf.push(t);
      continue;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      continue;
    }

    const el = node as Element;
    const tag = el.tagName;

    if (SINGLE_BLOCK_TAGS.has(tag)) {
      flushInline();
      const text = extractElementText(el);
      if (text) out.push(text);
    } else if (LIST_TAGS.has(tag)) {
      flushInline();
      collectListItems(el, out);
    } else if (tag === 'TABLE') {
      flushInline();
      collectTableRows(el, out);
    } else if (CONTAINER_TAGS.has(tag)) {
      flushInline();
      collectBlocksFromNodeList(el.childNodes, out);
    } else if (tag === 'BR' || tag === 'HR') {
      flushInline();
    } else {
      const text = extractElementText(el);
      if (text) inlineBuf.push(text);
    }
  }

  flushInline();
}

/**
 * 본문 HTML을 문단 단위 문자열 배열로 분리 (기획서 6.17절·T16 6절)
 * - 최상위 p·h1~h6·blockquote 각각 한 문단
 * - ul·ol은 li마다 한 문단
 * - table은 tr마다 한 문단
 * - 글자만 추출해 연속 공백을 하나로 정규화하고 빈 문단 제외
 */
export function splitBlocks(html: string | null | undefined): string[] {
  if (!html || !html.trim()) return [];
  const parser = new window.DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const blocks: string[] = [];
  collectBlocksFromNodeList(doc.body.childNodes, blocks);
  return blocks;
}

function pushGapRows(
  leftSlice: readonly string[],
  rightSlice: readonly string[],
  out: DiffBlockRow[]
): void {
  const pairCount = Math.min(leftSlice.length, rightSlice.length);
  for (let k = 0; k < pairCount; k++) {
    out.push({ kind: 'changed', left: leftSlice[k], right: rightSlice[k] });
  }
  for (let k = pairCount; k < leftSlice.length; k++) {
    out.push({ kind: 'removed', left: leftSlice[k], right: null });
  }
  for (let k = pairCount; k < rightSlice.length; k++) {
    out.push({ kind: 'added', left: null, right: rightSlice[k] });
  }
}

/**
 * 두 문단 배열을 최장 공통 부분열(LCS)로 맞춘 뒤 비교 결과 반환 (기획서 6.17절·T16 6절)
 * - 같은 문단은 'same'
 * - 맞은 문단 사이 구간의 왼쪽·오른쪽 문단을 앞에서부터 짝지어 'changed'
 * - 남은 문단은 'removed'(왼쪽만) 또는 'added'(오른쪽만)
 */
export function diffBlocks(
  a: readonly string[],
  b: readonly string[]
): DiffBlockRow[] {
  const m = a.length;
  const n = b.length;

  if (m === 0 && n === 0) return [];
  if (m === 0) {
    return b.map((text) => ({ kind: 'added', left: null, right: text }));
  }
  if (n === 0) {
    return a.map((text) => ({ kind: 'removed', left: text, right: null }));
  }

  // suffix DP: dp[i][j] = LCS length of a[i..] and b[j..]
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const matches: Array<[number, number]> = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      matches.push([i, j]);
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i += 1;
    } else {
      j += 1;
    }
  }

  const rows: DiffBlockRow[] = [];
  let prevA = -1;
  let prevB = -1;

  for (const [ai, bi] of matches) {
    pushGapRows(a.slice(prevA + 1, ai), b.slice(prevB + 1, bi), rows);
    rows.push({ kind: 'same', left: a[ai], right: b[bi] });
    prevA = ai;
    prevB = bi;
  }

  pushGapRows(a.slice(prevA + 1), b.slice(prevB + 1), rows);
  return rows;
}

export function summarizeDiff(rows: readonly DiffBlockRow[]): {
  changed: number;
  added: number;
  removed: number;
} {
  let changed = 0;
  let added = 0;
  let removed = 0;
  for (const row of rows) {
    if (row.kind === 'changed') changed += 1;
    else if (row.kind === 'added') added += 1;
    else if (row.kind === 'removed') removed += 1;
  }
  return { changed, added, removed };
}
