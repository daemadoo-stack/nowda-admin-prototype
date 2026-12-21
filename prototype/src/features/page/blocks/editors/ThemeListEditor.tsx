import { Button, Input, InputNumber, Radio } from 'antd';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ByteLimitInput } from '../../../../components/ByteLimitInput';
import { ContentSearchModal } from '../../../../components/ContentSearchModal';
import { StoredImage } from '../../../../components/StoredImage';
import { YmdRangeInput } from '../../../../components/YmdRangeInput';
import { useDb } from '../../../../data/db';
import {
  normalizeLangItems,
  type ThemeItem,
  type ThemeListSection,
} from '../../../../data/pageSchema';
import { buildContentsMap } from '../../../../data/selectors';
import type { LangCd, LinkTarget, MockVjContent } from '../../../../data/types';
import {
  createThemeItem,
  makeErrorDomKey,
  THEME_ITEM_MAX,
  type SectionFieldError,
} from '../defs';
import {
  FieldRow,
  L10nInput,
  makePositiveIntKeyDown,
  MoreLinkField,
} from '../fields';
import { LangItemList } from './LangItemList';
import type { BlockEditorProps } from './types';

const THEME_EMPTY_MSG =
  '등록된 테마여행이 없습니다. 이 언어 사용자 페이지에서는 이 섹션이 보이지 않습니다.';
const THEME_DELETE_CONFIRM_MSG =
  '테마여행을 삭제할까요? 저장하면 작성 중 내용에서 빠지고, 이미 게시한 내용은 게시 이력에 남습니다.';

type ContentModalTarget =
  | { mode: 'add'; lang: LangCd }
  | { mode: 'change'; lang: LangCd; itemId: string };

type ThemeItemFieldsProps = {
  sectionId: string;
  lang: LangCd;
  item: ThemeItem;
  linkedContent: MockVjContent | undefined;
  disabled: boolean;
  getError: (fieldKey: string, lang?: LangCd | null) => string | undefined;
  onPatch: (patch: Partial<ThemeItem>) => void;
  onOpenChangeContent: () => void;
};

function ThemeItemFields({
  sectionId,
  lang,
  item,
  linkedContent,
  disabled,
  getError,
  onPatch,
  onOpenChangeContent,
}: ThemeItemFieldsProps) {
  const contentsIdInputId = useId();
  const titleId = useId();
  const startId = useId();
  const endId = useId();

  const contentsErr = getError(`langItems.${item.id}.contentsId`, lang);
  const titleErr = getError(`langItems.${item.id}.title`, lang);
  const startErr = getError(`langItems.${item.id}.startDate`, lang);
  const endErr = getError(`langItems.${item.id}.endDate`, lang);
  const periodErr = getError(`langItems.${item.id}.period`, lang);

  return (
    <div className="sys-form-table">
      <FieldRow label="연결 콘텐츠 미리보기">
        {linkedContent ? (
          <div className="split-content-preview">
            <StoredImage
              src={linkedContent.THUMBNAIL}
              alt={linkedContent.TITLE_KR}
              width={96}
              height={64}
              className="split-content-thumb"
            />
            <div className="split-content-info">
              <div className="split-content-title">
                {linkedContent.TITLE_KR}
              </div>
              <div className="sys-form-help">{linkedContent.CONTENTS_TYPE}</div>
            </div>
          </div>
        ) : (
          <div className="split-content-preview split-content-missing">
            콘텐츠를 찾을 수 없습니다.
          </div>
        )}
      </FieldRow>

      <FieldRow
        label="콘텐츠 ID"
        htmlFor={contentsIdInputId}
        required
        error={contentsErr}
        errorKey={makeErrorDomKey(
          sectionId,
          `langItems.${item.id}.contentsId`,
          lang
        )}
      >
        <div className="sys-form-inline">
          <Input
            id={contentsIdInputId}
            value={item.contentsId ?? ''}
            readOnly
            disabled
            status={contentsErr ? 'error' : undefined}
            className="mono-text split-input-content-id"
          />
          {!disabled && (
            <Button size="small" onClick={onOpenChangeContent}>
              콘텐츠 변경
            </Button>
          )}
        </div>
      </FieldRow>

      <FieldRow
        label="테마 타이틀"
        htmlFor={titleId}
        required
        error={titleErr}
        errorKey={makeErrorDomKey(
          sectionId,
          `langItems.${item.id}.title`,
          lang
        )}
      >
        <ByteLimitInput
          id={titleId}
          value={item.title}
          onChange={(title) => onPatch({ title })}
          maxBytes={200}
          disabled={disabled}
          status={titleErr ? 'error' : undefined}
        />
      </FieldRow>

      <FieldRow label="열기 방식">
        <Radio.Group
          aria-label="열기 방식"
          value={item.linkTarget}
          disabled={disabled}
          onChange={(e) =>
            onPatch({ linkTarget: e.target.value as LinkTarget })
          }
          options={[
            { label: '현재 탭', value: 'current' },
            { label: '새 탭', value: 'new' },
          ]}
        />
      </FieldRow>

      <FieldRow
        label="노출 시작일 / 종료일"
        htmlFor={startId}
        help="비우면 상시 노출합니다."
      >
        <div
          data-error-key={makeErrorDomKey(
            sectionId,
            `langItems.${item.id}.period`,
            lang
          )}
          data-error-start-key={makeErrorDomKey(
            sectionId,
            `langItems.${item.id}.startDate`,
            lang
          )}
          data-error-end-key={makeErrorDomKey(
            sectionId,
            `langItems.${item.id}.endDate`,
            lang
          )}
        >
          <YmdRangeInput
            start={item.startDate}
            end={item.endDate}
            onChange={(startDate, endDate) => onPatch({ startDate, endDate })}
            disabled={disabled}
            startLabel="노출 시작일"
            endLabel="노출 종료일"
            startId={startId}
            endId={endId}
            startError={startErr}
            endError={endErr}
            error={periodErr}
          />
        </div>
      </FieldRow>
    </div>
  );
}

/**
 * 테마여행 목록 섹션의 공통 표시 옵션 편집 영역 (섹션 공통 LangTabs 내부)
 * - 제목(L10n, 자동 번역 대상) · 표시 개수(4~20) · 전체보기 링크
 */
export function ThemeListEditor({
  section,
  lang,
  disabled,
  onChange,
  getError,
}: BlockEditorProps<ThemeListSection>) {
  const countId = useId();
  const countErr = getError('count', null);

  return (
    <div className="sys-form-table">
      <L10nInput
        label="제목"
        required
        value={section.title}
        lang={lang}
        onChange={(title) => onChange({ ...section, title })}
        maxBytes={200}
        disabled={disabled}
        error={getError('title', lang)}
        errorKey={makeErrorDomKey(section.id, 'title', lang)}
      />

      <FieldRow
        label="표시 개수"
        htmlFor={countId}
        help="4~20"
        error={countErr}
        errorKey={makeErrorDomKey(section.id, 'count', null)}
      >
        <InputNumber<number>
          id={countId}
          min={4}
          max={20}
          maxLength={2}
          step={1}
          precision={0}
          changeOnWheel={false}
          style={{ width: 120 }}
          value={section.count}
          disabled={disabled}
          status={countErr ? 'error' : undefined}
          onKeyDown={makePositiveIntKeyDown(20)}
          onChange={(val) => {
            if (typeof val === 'number' && !Number.isNaN(val)) {
              onChange({ ...section, count: val });
            }
          }}
        />
      </FieldRow>

      <MoreLinkField
        value={section.more}
        onChange={(more) => onChange({ ...section, more })}
        disabled={disabled}
        error={getError('more.url', null)}
        errorKey={makeErrorDomKey(section.id, 'more.url', null)}
      />
    </div>
  );
}

export type ThemeListItemsEditorProps = {
  section: ThemeListSection;
  lang: LangCd;
  onLangChange: (lang: LangCd) => void;
  publishLangs: readonly LangCd[];
  disabled: boolean;
  onChange: (next: ThemeListSection) => void;
  allocItemId: () => string;
  getError: (fieldKey: string, lang?: LangCd | null) => string | undefined;
  errorLangs: readonly LangCd[];
  sectionErrors: readonly SectionFieldError[];
  forceExpand?: { itemId: string; nonce: number } | null;
};

/**
 * [D-45 · T52] 테마여행 목록 섹션의 언어별 항목 편집 영역 (옵션 아래 LangItemList + CMN-P01)
 */
export function ThemeListItemsEditor({
  section,
  lang,
  onLangChange,
  publishLangs,
  disabled,
  onChange,
  allocItemId,
  getError,
  errorLangs,
  sectionErrors,
  forceExpand,
}: ThemeListItemsEditorProps) {
  const contents = useDb((s) => s.tables.MOCK_VJ_CONTENTS);
  const contentsMap = useMemo(() => buildContentsMap(contents), [contents]);

  const normalizedLangItems = normalizeLangItems(section.langItems);

  const [modalTarget, setModalTarget] = useState<ContentModalTarget | null>(
    null
  );

  // 외부 검증 이동(forceExpand)과 로컬 항목 추가(exclusive 펼침)를 추가 effect 지연 없이 통합 관리
  const localNonceRef = useRef(0);
  const [localExpand, setLocalExpand] = useState<{
    itemId: string;
    nonce: number;
    exclusive?: boolean;
  } | null>(null);
  const [lastSeenPropNonce, setLastSeenPropNonce] = useState<number | null>(
    forceExpand?.nonce ?? null
  );
  const propNonce = forceExpand?.nonce ?? null;
  if (propNonce !== lastSeenPropNonce) {
    setLastSeenPropNonce(propNonce);
    if (localExpand !== null) {
      setLocalExpand(null);
    }
  }
  const effectiveForceExpand = localExpand ?? forceExpand ?? null;

  // 수정 권한이 사라지거나 삭제된 페이지가 되면 콘텐츠 검색 팝업 닫기
  useEffect(() => {
    if (disabled && modalTarget !== null) {
      setModalTarget(null);
    }
  }, [disabled, modalTarget]);

  // [테마여행 추가] 후 새로 펼쳐진 항목의 테마 타이틀 입력란으로 포커스 이동
  const listContainerRef = useRef<HTMLDivElement>(null);
  const [pendingFocus, setPendingFocus] = useState<{
    itemId: string;
    lang: LangCd;
    nonce: number;
  } | null>(null);

  useEffect(() => {
    if (!pendingFocus) return;
    const domKey = makeErrorDomKey(
      section.id,
      `langItems.${pendingFocus.itemId}.title`,
      pendingFocus.lang
    );

    const findTitleInput = (): {
      container: HTMLElement;
      input: HTMLInputElement;
    } | null => {
      const root = listContainerRef.current;
      if (!root) return null;
      const candidates = root.querySelectorAll<HTMLElement>('[data-error-key]');
      for (const el of candidates) {
        if (el.getAttribute('data-error-key') !== domKey) continue;
        if (el.offsetParent === null) continue;
        const input = el.querySelector<HTMLInputElement>(
          'input:not([disabled]):not([type="hidden"])'
        );
        if (input) return { container: el, input };
      }
      return null;
    };

    const focusImmediate = () => {
      const found = findTitleInput();
      if (!found) return;
      found.container.scrollIntoView({ behavior: 'smooth', block: 'center' });
      found.input.focus({ preventScroll: true });
    };

    const refocusIfModalStoleIt = () => {
      const found = findTitleInput();
      if (!found) return;
      if (document.activeElement === found.input) return;
      const active = document.activeElement;
      if (
        !active ||
        active === document.body ||
        Boolean(active.closest('.ant-modal-wrap')) ||
        Boolean(active.closest('.pge-item-list-footer'))
      ) {
        found.input.focus({ preventScroll: true });
      }
    };

    let innerFrameId = 0;
    const outerFrameId = window.requestAnimationFrame(() => {
      innerFrameId = window.requestAnimationFrame(focusImmediate);
    });
    // Ant Design Modal 닫힘 전환이 끝난 뒤 [테마여행 추가] 버튼으로 포커스가 되돌아가는 경우 보정
    const timer1 = window.setTimeout(refocusIfModalStoleIt, 150);
    const timer2 = window.setTimeout(() => {
      refocusIfModalStoleIt();
      setPendingFocus(null);
    }, 360);

    return () => {
      window.cancelAnimationFrame(outerFrameId);
      if (innerFrameId) window.cancelAnimationFrame(innerFrameId);
      window.clearTimeout(timer1);
      window.clearTimeout(timer2);
    };
  }, [pendingFocus, section.id]);

  const updateItem = (
    targetLang: LangCd,
    itemId: string,
    patch: Partial<ThemeItem>
  ) => {
    const nextList = normalizedLangItems[targetLang].map((it) =>
      it.id === itemId ? { ...it, ...patch } : it
    );
    onChange({
      ...section,
      langItems: {
        ...normalizedLangItems,
        [targetLang]: nextList,
      },
    });
  };

  const handleSelectContent = (content: MockVjContent) => {
    if (disabled || !modalTarget) return;

    if (modalTarget.mode === 'add') {
      const targetLang = modalTarget.lang;
      const currentList = normalizedLangItems[targetLang];
      if (currentList.length >= THEME_ITEM_MAX) return;

      const created = createThemeItem(allocItemId(), content.CONTENTSID);
      onChange({
        ...section,
        langItems: {
          ...normalizedLangItems,
          [targetLang]: [...currentList, created],
        },
      });

      localNonceRef.current += 1;
      const nonce = localNonceRef.current;
      setLocalExpand({
        itemId: created.id,
        nonce: -nonce,
        exclusive: true,
      });
      setPendingFocus({ itemId: created.id, lang: targetLang, nonce });
      return;
    }

    // [콘텐츠 변경]: contentsId와 미리보기만 바뀌고 타이틀 등은 그대로 유지 (Q-PGB-05)
    updateItem(modalTarget.lang, modalTarget.itemId, {
      contentsId: content.CONTENTSID,
    });
  };

  return (
    <div ref={listContainerRef}>
      <LangItemList<ThemeItem>
        langItems={normalizedLangItems}
        publishLangs={publishLangs}
        activeLang={lang}
        onActiveLangChange={onLangChange}
        disabled={disabled}
        max={THEME_ITEM_MAX}
        requirePeriod={false}
        itemPrefix="테마"
        actionSubject="테마여행"
        emptyPeriodLabel="상시"
        addButtonLabel="테마여행 추가"
        emptyMessage={THEME_EMPTY_MSG}
        deleteConfirmMessage={THEME_DELETE_CONFIRM_MSG}
        getTitle={(item) => item.title}
        onChange={(nextLangItems) =>
          onChange({
            ...section,
            langItems: nextLangItems,
          })
        }
        onAdd={(targetLang) => {
          if (disabled) return;
          if (normalizedLangItems[targetLang].length >= THEME_ITEM_MAX) return;
          setModalTarget({ mode: 'add', lang: targetLang });
        }}
        errorLangs={errorLangs}
        sectionErrors={sectionErrors}
        forceExpand={effectiveForceExpand}
        renderBody={(item, _idx, itemLang) => (
          <ThemeItemFields
            sectionId={section.id}
            lang={itemLang}
            item={item}
            linkedContent={
              item.contentsId ? contentsMap.get(item.contentsId) : undefined
            }
            disabled={disabled}
            getError={getError}
            onPatch={(patch) => updateItem(itemLang, item.id, patch)}
            onOpenChangeContent={() => {
              if (disabled) return;
              setModalTarget({
                mode: 'change',
                lang: itemLang,
                itemId: item.id,
              });
            }}
          />
        )}
      />

      {!disabled && (
        <ContentSearchModal
          open={modalTarget !== null}
          onClose={() => setModalTarget(null)}
          onSelect={handleSelectContent}
        />
      )}
    </div>
  );
}
