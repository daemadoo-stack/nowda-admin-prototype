import { useAuthStore } from '../../app/authStore';
import { useDb } from '../../data/db';
import {
  normalizeLangItems,
  type L10n,
  type PageData,
  type PageSection,
} from '../../data/pageSchema';
import type { LangCd, NwdPage, NwdPageRevision } from '../../data/types';
import { nowStr } from '../../lib/format';
import { getLangInfo, LANGS } from '../../lib/langs';
import { requiredMsg } from '../../lib/messages';
import { BLOCK_DEFS, type SectionFieldError } from './blocks/defs';

export type PublishFieldError = SectionFieldError & {
  /** 1-based 순서 (sections 배열 기준) */
  sectionOrder: number;
  /** 블록 화면 이름 (예: '이미지+문단') */
  blockName: string;
  /** 언어 탭 이름 또는 '공통' */
  langLabel: string;
  /** 필드 화면 이름 (예: '제목', '카드 1 단계 표시', '전체보기 링크') */
  fieldLabel: string;
};

export type PublishValidationResult = {
  ok: boolean;
  /** 보이는 섹션이 0개일 때 오류 문구 */
  globalError: string | null;
  /** 보이는 섹션들의 비어 있는 필수 항목 목록 */
  errors: PublishFieldError[];
};

export type PageDiffSummary =
  | { isFirstPublish: true }
  | {
      isFirstPublish: false;
      added: number;
      removed: number;
      hiddenChanged: number;
      contentChanged: number;
      orderChanged: boolean;
    };

export const NO_VISIBLE_SECTION_MSG =
  '보이는 섹션이 1개 이상 있어야 게시할 수 있습니다.';
export const NO_PUBLISH_DIFF_MSG = '게시본과 바뀐 내용이 없습니다.';

/** 한국어 숫자 받침에 따라 게시본 번호 뒤 조사('으로' | '로') 반환 */
export function revParticle(revNo: number): '으로' | '로' {
  const abs = Math.abs(Math.trunc(revNo));
  const lastDigit = abs % 10;
  // 0(영/십), 3(삼), 6(육)은 '으로', 1(일)·7(칠)·8(팔)은 ㄹ 받침이라 '로', 2·4·5·9는 받침 없어 '로'
  if (lastDigit === 0 || lastDigit === 3 || lastDigit === 6) {
    return '으로';
  }
  return '로';
}

export function deepClonePageData(data: PageData): PageData {
  return JSON.parse(JSON.stringify(data)) as PageData;
}

function normalizePublishLangs(langs: readonly LangCd[]): LangCd[] {
  const set = new Set<LangCd>(langs);
  set.add('kr');
  return LANGS.filter((l) => set.has(l.code)).map((l) => l.code);
}

function isBlank(val: string | null | undefined): boolean {
  return !val || val.trim().length === 0;
}

/**
 * 게시 검증 (기획서 6.19·7.8절, T20 §3 · D-45 T51·T52)
 * - 보이는 섹션(hidden === false)이 0개면 globalError 반환
 * - 보이는 섹션마다 게시 언어(langs)의 필수 문구, 필수 이미지·링크, 표시한 전체보기 주소,
 *   배너 슬라이드·테마여행 목록 항목 필수값 검사
 */
export function validatePublish(
  data: PageData,
  validContentIds?: ReadonlySet<string>
): PublishValidationResult {
  const visibleSections = data.sections.filter((s) => !s.hidden);
  if (visibleSections.length === 0) {
    return {
      ok: false,
      globalError: NO_VISIBLE_SECTION_MSG,
      errors: [],
    };
  }

  const contentIdSet =
    validContentIds ??
    new Set(useDb.getState().tables.MOCK_VJ_CONTENTS.map((c) => c.CONTENTSID));
  const publishLangs = normalizePublishLangs(data.langs);
  const errors: PublishFieldError[] = [];

  for (let sIdx = 0; sIdx < data.sections.length; sIdx += 1) {
    const sec = data.sections[sIdx];
    if (sec.hidden) continue;

    const sectionOrder = sIdx + 1;
    const blockName = BLOCK_DEFS[sec.type].name;

    const pushL10nIfEmpty = (
      fieldKey: string,
      l10n: L10n,
      lang: LangCd,
      fieldLabel: string,
      inputLabel: string,
      itemId?: string
    ) => {
      if (isBlank(l10n[lang])) {
        errors.push({
          sectionId: sec.id,
          sectionOrder,
          blockName,
          fieldKey,
          lang,
          langLabel: getLangInfo(lang).tab,
          fieldLabel,
          itemId,
          message: requiredMsg(inputLabel, 'input'),
        });
      }
    };

    const pushCommonIfEmpty = (
      fieldKey: string,
      val: string | null | undefined,
      fieldLabel: string,
      inputLabel: string,
      kind: 'input' | 'file',
      itemId?: string
    ) => {
      if (isBlank(val)) {
        errors.push({
          sectionId: sec.id,
          sectionOrder,
          blockName,
          fieldKey,
          lang: null,
          langLabel: '공통',
          fieldLabel,
          itemId,
          message: requiredMsg(inputLabel, kind),
        });
      }
    };

    // 언어별 필수 문구 (KO → EN → JP → ZH_CN → ZH_TW 순서, R-07)
    for (const lang of publishLangs) {
      switch (sec.type) {
        case 'intro':
          pushL10nIfEmpty('title', sec.title, lang, '제목', '제목');
          pushL10nIfEmpty('body', sec.body, lang, '본문', '본문');
          break;
        case 'imageText':
          pushL10nIfEmpty('title', sec.title, lang, '제목', '제목');
          pushL10nIfEmpty('body', sec.body, lang, '본문', '본문');
          pushL10nIfEmpty('imageAlt', sec.imageAlt, lang, '대체 글', '대체 글');
          break;
        case 'levelCards':
          pushL10nIfEmpty('title', sec.title, lang, '제목', '제목');
          sec.cards.forEach((card, idx) => {
            const n = idx + 1;
            pushL10nIfEmpty(
              `cards.${card.id}.level`,
              card.level,
              lang,
              `카드 ${n} 레벨 표시`,
              '레벨 표시',
              card.id
            );
            pushL10nIfEmpty(
              `cards.${card.id}.name`,
              card.name,
              lang,
              `카드 ${n} 레벨 이름`,
              '레벨 이름',
              card.id
            );
            pushL10nIfEmpty(
              `cards.${card.id}.condition`,
              card.condition,
              lang,
              `카드 ${n} 조건`,
              '조건',
              card.id
            );
            pushL10nIfEmpty(
              `cards.${card.id}.benefits`,
              card.benefits,
              lang,
              `카드 ${n} 혜택`,
              '혜택',
              card.id
            );
          });
          break;
        case 'stepCards':
          pushL10nIfEmpty('title', sec.title, lang, '제목', '제목');
          sec.cards.forEach((card, idx) => {
            const n = idx + 1;
            pushL10nIfEmpty(
              `cards.${card.id}.stepLabel`,
              card.stepLabel,
              lang,
              `카드 ${n} 단계 표시`,
              '단계 표시',
              card.id
            );
            pushL10nIfEmpty(
              `cards.${card.id}.title`,
              card.title,
              lang,
              `카드 ${n} 제목`,
              '제목',
              card.id
            );
            pushL10nIfEmpty(
              `cards.${card.id}.body`,
              card.body,
              lang,
              `카드 ${n} 설명`,
              '설명',
              card.id
            );
          });
          break;
        case 'iconGrid':
          pushL10nIfEmpty('title', sec.title, lang, '제목', '제목');
          sec.items.forEach((item, idx) => {
            const n = idx + 1;
            pushL10nIfEmpty(
              `items.${item.id}.label`,
              item.label,
              lang,
              `항목 ${n} 이름`,
              '이름',
              item.id
            );
          });
          break;
        case 'notice':
          pushL10nIfEmpty('body', sec.body, lang, '본문', '본문');
          break;
        case 'button':
          pushL10nIfEmpty('label', sec.label, lang, '버튼 글자', '버튼 글자');
          break;
        case 'quickLinks':
          sec.items.forEach((item, idx) => {
            const n = idx + 1;
            pushL10nIfEmpty(
              `items.${item.id}.label`,
              item.label,
              lang,
              `항목 ${n} 글자`,
              '글자',
              item.id
            );
          });
          break;
        case 'table':
          // 제목은 선택 입력 (D-37②) — 게시 검증에서 뺀다
          sec.headers.forEach((header, idx) => {
            pushL10nIfEmpty(
              `headers.${idx}`,
              header,
              lang,
              `열 머리 ${idx + 1}`,
              '열 머리'
            );
          });
          sec.rows.forEach((row, idx) => {
            if (row.cells.length === 0) return;
            pushL10nIfEmpty(
              `rows.${row.id}.cells.0`,
              row.cells[0],
              lang,
              `행 ${idx + 1} 첫 칸`,
              '첫 칸',
              row.id
            );
          });
          break;
        case 'cardGroup':
          pushL10nIfEmpty('title', sec.title, lang, '제목', '제목');
          sec.cards.forEach((card, idx) => {
            const n = idx + 1;
            pushL10nIfEmpty(
              `cards.${card.id}.title`,
              card.title,
              lang,
              `카드 ${n} 제목`,
              '카드 제목',
              card.id
            );
            pushL10nIfEmpty(
              `cards.${card.id}.body`,
              card.body,
              lang,
              `카드 ${n} 설명`,
              '설명',
              card.id
            );
            if (card.image) {
              pushL10nIfEmpty(
                `cards.${card.id}.imageAlt`,
                card.imageAlt,
                lang,
                `카드 ${n} 대체 글`,
                '대체 글',
                card.id
              );
            }
            if (!isBlank(card.buttonUrl)) {
              pushL10nIfEmpty(
                `cards.${card.id}.buttonLabel`,
                card.buttonLabel,
                lang,
                `카드 ${n} 버튼 글자`,
                '버튼 글자',
                card.id
              );
            }
          });
          break;
        case 'bannerSlide': {
          const items = normalizeLangItems(sec.langItems)[lang];
          const langLabel = getLangInfo(lang).tab;
          items.forEach((item, idx) => {
            if (item.hidden) return;
            const n = idx + 1;
            const pushBannerMissing = (
              fieldKey: string,
              fieldName: string,
              kind: 'input' | 'file'
            ) => {
              errors.push({
                sectionId: sec.id,
                sectionOrder,
                blockName,
                fieldKey,
                lang,
                langLabel,
                fieldLabel: `배너 ${n} ${fieldName}`,
                itemId: item.id,
                message: requiredMsg(fieldName, kind),
              });
            };
            if (isBlank(item.name)) {
              pushBannerMissing(`langItems.${item.id}.name`, '배너명', 'input');
            }
            if (isBlank(item.image)) {
              pushBannerMissing(
                `langItems.${item.id}.image`,
                '배너 이미지',
                'file'
              );
            }
            if (isBlank(item.startDate)) {
              pushBannerMissing(
                `langItems.${item.id}.startDate`,
                '노출 시작일',
                'input'
              );
            }
            if (isBlank(item.endDate)) {
              pushBannerMissing(
                `langItems.${item.id}.endDate`,
                '노출 종료일',
                'input'
              );
            }
          });
          break;
        }
        case 'partnerList':
        case 'eventList':
          pushL10nIfEmpty('title', sec.title, lang, '제목', '제목');
          break;
        case 'themeList': {
          pushL10nIfEmpty('title', sec.title, lang, '제목', '제목');
          const items = normalizeLangItems(sec.langItems)[lang];
          const langLabel = getLangInfo(lang).tab;
          items.forEach((item, idx) => {
            if (item.hidden) return;
            const n = idx + 1;
            if (isBlank(item.contentsId)) {
              errors.push({
                sectionId: sec.id,
                sectionOrder,
                blockName,
                fieldKey: `langItems.${item.id}.contentsId`,
                lang,
                langLabel,
                fieldLabel: `테마 ${n} 연결 콘텐츠`,
                itemId: item.id,
                message: requiredMsg('연결 콘텐츠', 'select'),
              });
            } else if (!contentIdSet.has(item.contentsId!)) {
              errors.push({
                sectionId: sec.id,
                sectionOrder,
                blockName,
                fieldKey: `langItems.${item.id}.contentsId`,
                lang,
                langLabel,
                fieldLabel: `테마 ${n} 연결 콘텐츠`,
                itemId: item.id,
                message: '콘텐츠를 찾을 수 없습니다.',
              });
            }
            if (isBlank(item.title)) {
              errors.push({
                sectionId: sec.id,
                sectionOrder,
                blockName,
                fieldKey: `langItems.${item.id}.title`,
                lang,
                langLabel,
                fieldLabel: `테마 ${n} 테마 타이틀`,
                itemId: item.id,
                message: requiredMsg('테마 타이틀', 'input'),
              });
            }
          });
          break;
        }
      }
    }

    // 언어 공통 필수 항목 (이미지 · 링크 · 전체보기 주소)
    switch (sec.type) {
      case 'imageText':
        pushCommonIfEmpty('image', sec.image, '이미지', '이미지', 'file');
        break;
      case 'iconGrid':
        sec.items.forEach((item, idx) => {
          const n = idx + 1;
          pushCommonIfEmpty(
            `items.${item.id}.icon`,
            item.icon,
            `항목 ${n} 아이콘`,
            '아이콘',
            'file',
            item.id
          );
        });
        break;
      case 'button':
        pushCommonIfEmpty('url', sec.url, '링크', '링크', 'input');
        break;
      case 'cardGroup':
        sec.cards.forEach((card, idx) => {
          // 국문 버튼 글자가 있는데 링크가 비면 '버튼 링크' 필수
          if (!isBlank(card.buttonLabel.kr)) {
            pushCommonIfEmpty(
              `cards.${card.id}.buttonUrl`,
              card.buttonUrl,
              `카드 ${idx + 1} 버튼 링크`,
              '버튼 링크',
              'input',
              card.id
            );
          }
        });
        break;
      case 'quickLinks':
        sec.items.forEach((item, idx) => {
          const n = idx + 1;
          pushCommonIfEmpty(
            `items.${item.id}.url`,
            item.url,
            `항목 ${n} 링크`,
            '링크',
            'input',
            item.id
          );
        });
        break;
      case 'partnerList':
      case 'eventList':
      case 'themeList':
        if (sec.more.show) {
          pushCommonIfEmpty(
            'more.url',
            sec.more.url,
            '전체보기 링크',
            '전체보기 링크 주소',
            'input'
          );
        }
        break;
      default:
        break;
    }
  }

  return {
    ok: errors.length === 0,
    globalError: null,
    errors,
  };
}

/** 게시 오류 요약 줄 포맷: `{순서}. {블록 이름} · {탭 이름} · {필드 화면 이름}` */
export function formatPublishErrorLine(err: PublishFieldError): string {
  return `${err.sectionOrder}. ${err.blockName} · ${err.langLabel} · ${err.fieldLabel}`;
}

/** 객체 키 순서와 무관한 비교용 직렬화 */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => stableStringify(v)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
    .join(',')}}`;
}

function sectionContentKey(sec: PageSection): string {
  const { hidden: _hidden, ...rest } = sec;
  void _hidden;
  return stableStringify(rest);
}

/** 현재 게시본 DATA와 작성 중 DATA가 JSON 기준으로 완전히 같은지 확인 */
export function isSamePageData(
  a: PageData | null | undefined,
  b: PageData | null | undefined
): boolean {
  if (!a || !b) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * 현재 게시본과 섹션 id(+ type 일치) 기준 비교 (기획서 6.19·T20 §3):
 * - 추가: 지금만 있는 id(또는 같은 id라도 블록 type이 바뀐 경우)
 * - 삭제: 게시본에만 있는 id(또는 같은 id라도 블록 type이 바뀐 경우)
 * - 숨김 바뀜: 같은 id·type의 hidden 다름
 * - 내용 바뀜: 같은 id·type에서 hidden을 뺀 나머지 JSON이 다름
 * - 순서 바뀜: 공통 id(같은 id·type)의 순서가 다름
 */
export function computePageDiff(
  prevData: PageData | null,
  nextData: PageData
): PageDiffSummary {
  if (!prevData) {
    return { isFirstPublish: true };
  }

  const prevMap = new Map<string, PageSection>(
    prevData.sections.map((s) => [s.id, s])
  );
  const nextMap = new Map<string, PageSection>(
    nextData.sections.map((s) => [s.id, s])
  );

  let added = 0;
  let removed = 0;
  let hiddenChanged = 0;
  let contentChanged = 0;
  const commonIds = new Set<string>();

  for (const sec of nextData.sections) {
    const prev = prevMap.get(sec.id);
    if (!prev || prev.type !== sec.type) {
      added += 1;
      continue;
    }
    commonIds.add(sec.id);
    if (prev.hidden !== sec.hidden) {
      hiddenChanged += 1;
    }
    if (sectionContentKey(prev) !== sectionContentKey(sec)) {
      contentChanged += 1;
    }
  }

  for (const sec of prevData.sections) {
    const next = nextMap.get(sec.id);
    if (!next || next.type !== sec.type) {
      removed += 1;
    }
  }

  const prevCommonOrder = prevData.sections
    .filter((s) => commonIds.has(s.id))
    .map((s) => s.id);
  const nextCommonOrder = nextData.sections
    .filter((s) => commonIds.has(s.id))
    .map((s) => s.id);

  let orderChanged = false;
  for (let i = 0; i < prevCommonOrder.length; i += 1) {
    if (prevCommonOrder[i] !== nextCommonOrder[i]) {
      orderChanged = true;
      break;
    }
  }

  return {
    isFirstPublish: false,
    added,
    removed,
    hiddenChanged,
    contentChanged,
    orderChanged,
  };
}

export function formatPageDiff(diff: PageDiffSummary): string {
  if (diff.isFirstPublish) return '첫 게시';
  return `섹션 추가 ${diff.added} · 삭제 ${diff.removed} · 숨김 바뀜 ${diff.hiddenChanged} · 내용 바뀜 ${diff.contentChanged} · 순서 바뀜 ${diff.orderChanged ? '예' : '아니오'}`;
}

/** 페이지의 다음 게시본 번호(해당 페이지 최대 REV_NO + 1, 없으면 1) */
export function nextPageRevNo(
  revisions: readonly NwdPageRevision[],
  pageId: string
): number {
  let maxRev = 0;
  for (const r of revisions) {
    if (r.PAGEID === pageId && r.REV_NO > maxRev) {
      maxRev = r.REV_NO;
    }
  }
  return maxRev + 1;
}

export type PublishPageParams = {
  mode: 'create' | 'edit';
  pageId: string;
  pageName: string;
  description: string | null;
  draftData: PageData;
  memo: string;
};

/**
 * 게시 저장 (T20 §3):
 * - NWD_PAGE의 DRAFT_DATA·DRAFT_CHANGED 저장 + PUBLISHED_REV 갱신 (신규면 행 추가)
 * - NWD_PAGE_REVISION 추가 (REVID nextId('PRV', 8), REV_NO 최대 + 1, DATA 깊은 복사)
 */
export function publishPageRevision(params: PublishPageParams): {
  page: NwdPage;
  revision: NwdPageRevision;
} {
  const db = useDb.getState();
  const actor = useAuthStore.getState().session?.ADMIN_ID ?? 'admin';
  const now = nowStr();
  const revNo = nextPageRevNo(db.tables.NWD_PAGE_REVISION, params.pageId);
  const revId = db.nextId('PRV', 8);
  const draftCopy = deepClonePageData(params.draftData);
  const revCopy = deepClonePageData(params.draftData);
  const trimmedMemo = params.memo.trim();

  let savedPage: NwdPage;
  if (params.mode === 'create') {
    savedPage = db.insert('NWD_PAGE', {
      PAGEID: params.pageId,
      PAGE_NAME: params.pageName,
      DESCRIPTION: params.description,
      DRAFT_DATA: draftCopy,
      DRAFT_CHANGED: now,
      PUBLISHED_REV: revNo,
      USEYN: 'y',
    });
  } else {
    const updated = db.update('NWD_PAGE', params.pageId, {
      PAGE_NAME: params.pageName,
      DESCRIPTION: params.description,
      DRAFT_DATA: draftCopy,
      DRAFT_CHANGED: now,
      PUBLISHED_REV: revNo,
    });
    if (!updated) {
      throw new Error(`페이지를 찾을 수 없습니다: ${params.pageId}`);
    }
    savedPage = updated;
  }

  const revision = db.insert('NWD_PAGE_REVISION', {
    REVID: revId,
    PAGEID: params.pageId,
    REV_NO: revNo,
    DATA: revCopy,
    PUBLISHED_AT: now,
    PUBLISHED_BY: actor,
    MEMO: trimmedMemo ? trimmedMemo : null,
    RESTORED_FROM_REV: null,
  });

  return { page: savedPage, revision };
}

/**
 * 이전 게시본으로 되돌리기 (Q-PGE-02 확정, T20 §4):
 * - 새 NWD_PAGE_REVISION insert (DATA 복사, RESTORED_FROM_REV = target.REV_NO, MEMO = `#{n}에서 되돌림`)
 * - NWD_PAGE.PUBLISHED_REV = m, DRAFT_DATA = 같은 DATA 복사, DRAFT_CHANGED = 지금
 * - 기존 이력 행은 고치거나 지우지 않는다.
 */
export function restorePageRevision(
  pageId: string,
  targetRevision: NwdPageRevision
): {
  page: NwdPage;
  revision: NwdPageRevision;
} {
  const db = useDb.getState();
  const actor = useAuthStore.getState().session?.ADMIN_ID ?? 'admin';
  const now = nowStr();
  const nextRev = nextPageRevNo(db.tables.NWD_PAGE_REVISION, pageId);
  const revId = db.nextId('PRV', 8);
  const revCopy = deepClonePageData(targetRevision.DATA);
  const draftCopy = deepClonePageData(targetRevision.DATA);

  const revision = db.insert('NWD_PAGE_REVISION', {
    REVID: revId,
    PAGEID: pageId,
    REV_NO: nextRev,
    DATA: revCopy,
    PUBLISHED_AT: now,
    PUBLISHED_BY: actor,
    MEMO: `#${targetRevision.REV_NO}에서 되돌림`,
    RESTORED_FROM_REV: targetRevision.REV_NO,
  });

  const updated = db.update('NWD_PAGE', pageId, {
    PUBLISHED_REV: nextRev,
    DRAFT_DATA: draftCopy,
    DRAFT_CHANGED: now,
  });
  if (!updated) {
    throw new Error(`페이지를 찾을 수 없습니다: ${pageId}`);
  }

  return { page: updated, revision };
}
