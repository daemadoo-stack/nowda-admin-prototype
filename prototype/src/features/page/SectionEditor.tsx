import { TranslationOutlined } from '@ant-design/icons';
import { Alert, Button, Radio, Tag } from 'antd';
import { useCallback, useMemo, useState } from 'react';
import { useMenuPerm } from '../../app/permission';
import { useTabsStore } from '../../app/tabsStore';
import { getMessageApi, getModalApi } from '../../app/unsaved';
import { LangTabs, MockTranslateNotice } from '../../components/LangTabs';
import { useDb } from '../../data/db';
import type { PageSection, SectionBackground } from '../../data/pageSchema';
import { pageBlockData } from '../../data/selectors';
import type { LangCd } from '../../data/types';
import { getLangInfo, type LangInfo } from '../../lib/langs';
import {
  BLOCK_DEFS,
  isDataBlock,
  sectionHasKrText,
  sectionHasLangText,
  type SectionFieldError,
} from './blocks/defs';
import { BlockEditorDispatcher } from './blocks/editors';
import { ThemeListItemsEditor } from './blocks/editors/ThemeListEditor';
import { SectionTabActiveContext } from './blocks/fields';

export type SectionEditorProps = {
  section: PageSection | null;
  sectionIndex: number;
  allSections: readonly PageSection[];
  publishLangs: readonly LangCd[];
  activeLang: LangCd;
  onActiveLangChange: (lang: LangCd) => void;
  disabled: boolean;
  onChangeSection: (next: PageSection) => void;
  onTranslateSection: (sectionId: string, lang: LangCd) => Promise<void>;
  onTranslateAllSections: (lang: LangCd) => Promise<void>;
  allocItemId: () => string;
  sectionErrors: readonly SectionFieldError[];
  forceExpand?: { itemId: string; nonce: number } | null;
  translatedFlags: Readonly<Record<string, boolean>>;
};

function confirmModal(content: string): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    getModalApi().confirm({
      title: null,
      icon: null,
      content,
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}

/**
 * PGE-02 오른쪽 섹션 편집 영역 (기획서 6.19절 · 7.8절 · pge.html #15~#29)
 */
export function SectionEditor({
  section,
  sectionIndex,
  allSections,
  publishLangs,
  activeLang,
  onActiveLangChange,
  disabled,
  onChangeSection,
  onTranslateSection,
  onTranslateAllSections,
  allocItemId,
  sectionErrors,
  forceExpand,
  translatedFlags,
}: SectionEditorProps) {
  const tables = useDb((s) => s.tables);
  const openTab = useTabsStore((s) => s.openTab);

  // 데이터 연결 블록 원본 메뉴 조회 권한 (훅 규칙 준수를 위해 최상위에서 고정 호출)
  const partnerPerm = useMenuPerm('partner');
  const eventPerm = useMenuPerm('event');

  const [translatingAllLang, setTranslatingAllLang] = useState<LangCd | null>(
    null
  );

  const dataMenuReadable: Record<'partner' | 'event', boolean> = {
    partner: partnerPerm.read,
    event: eventPerm.read,
  };

  const matchedDataCount = useMemo(() => {
    if (!section || !isDataBlock(section.type)) return null;
    return pageBlockData(tables, section, activeLang).length;
  }, [tables, section, activeLang]);

  const optionErrors = useMemo(() => {
    if (!section || section.type !== 'themeList') return sectionErrors;
    return sectionErrors.filter((e) => !e.fieldKey.startsWith('langItems.'));
  }, [section, sectionErrors]);

  const itemSectionErrors = useMemo(() => {
    if (!section || section.type !== 'themeList') return [];
    return sectionErrors.filter((e) => e.fieldKey.startsWith('langItems.'));
  }, [section, sectionErrors]);

  const errorLangs = useMemo(() => {
    const langs = new Set<LangCd>();
    for (const err of optionErrors) {
      if (err.lang) langs.add(err.lang);
    }
    return Array.from(langs);
  }, [optionErrors]);

  const itemErrorLangs = useMemo(() => {
    const langs = new Set<LangCd>();
    for (const err of itemSectionErrors) {
      if (err.lang) langs.add(err.lang);
    }
    return Array.from(langs);
  }, [itemSectionErrors]);

  const getError = useCallback(
    (fieldKey: string, lang?: LangCd | null): string | undefined => {
      const found = sectionErrors.find(
        (e) =>
          e.fieldKey === fieldKey &&
          (lang === undefined ? true : e.lang === lang)
      );
      return found?.message;
    },
    [sectionErrors]
  );

  if (!section) {
    return (
      <section className="pge-section-editor-pane" aria-label="섹션 편집">
        <div className="pge-section-editor-empty">
          왼쪽에서 섹션을 고르세요.
        </div>
      </section>
    );
  }

  const def = BLOCK_DEFS[section.type];
  const activeLangInfo = getLangInfo(activeLang);

  const handleTranslateCurrent = async (lang: LangInfo): Promise<void> => {
    if (disabled) return;
    if (!sectionHasKrText(section)) {
      getMessageApi().warning('국문 내용을 먼저 입력하세요.');
      return;
    }
    if (sectionHasLangText(section, lang.code)) {
      const ok = await confirmModal('기존 내용을 덮어씁니다. 계속할까요?');
      if (!ok) return;
    }
    await onTranslateSection(section.id, lang.code);
  };

  const handleTranslateAllClick = async (lang: LangInfo): Promise<void> => {
    if (disabled || translatingAllLang) return;
    if (!allSections.some(sectionHasKrText)) {
      getMessageApi().warning('국문 내용을 먼저 입력하세요.');
      return;
    }
    const ok = await confirmModal(
      `모든 섹션의 ${lang.tab} 문구를 국문에서 번역해 덮어씁니다. 계속할까요?`
    );
    if (!ok) return;
    setTranslatingAllLang(lang.code);
    try {
      await onTranslateAllSections(lang.code);
    } finally {
      setTranslatingAllLang(null);
    }
  };

  return (
    <section className="pge-section-editor-pane" aria-label="섹션 편집">
      {/* 섹션 머리 */}
      <div className="pge-section-editor-head">
        <div className="pge-section-editor-title-row">
          <h3 className="pge-section-editor-title">
            {sectionIndex + 1}. {def.name}
          </h3>
          {isDataBlock(section.type) && (
            <Tag className="pge-mini-tag pge-data-tag">데이터</Tag>
          )}
          {section.hidden && (
            <Tag className="pge-mini-tag pge-hidden-tag">숨김</Tag>
          )}
        </div>
        <p className="pge-section-editor-desc">{def.description}</p>
      </div>

      {/* 데이터 연결 블록 파란 안내 + 현재 조건 건수 */}
      {def.dataSource && (
        <div className="pge-data-banner-wrap">
          <Alert
            type="info"
            showIcon
            message={`이 섹션의 내용은 '${def.dataSource.menuLabel}'에서 관리합니다. 여기서는 표시 옵션만 정합니다.`}
            action={
              dataMenuReadable[def.dataSource.menuId] ? (
                <Button
                  size="small"
                  onClick={() => openTab(def.dataSource!.menuId)}
                >
                  {def.dataSource.menuLabel} 열기
                </Button>
              ) : undefined
            }
          />
          {matchedDataCount !== null && (
            <div className="pge-data-count">
              지금 조건에 맞는 데이터: {activeLangInfo.name}{' '}
              <strong>{matchedDataCount}</strong>건
            </div>
          )}
        </div>
      )}

      {/* 공통 옵션: 배경 (bannerSlide 제외) */}
      {def.hasBackground && (
        <div className="sys-form-table pge-bg-option-table">
          <div className="sys-form-row">
            <div className="sys-form-th">
              <span>배경</span>
            </div>
            <div className="sys-form-td">
              <Radio.Group
                aria-label="배경"
                value={section.background}
                disabled={disabled}
                onChange={(e) =>
                  onChangeSection({
                    ...section,
                    background: e.target.value as SectionBackground,
                  })
                }
                options={[
                  { label: '흰색', value: 'white' },
                  { label: '연한 색', value: 'tint' },
                  { label: '어두운 색', value: 'dark' },
                  { label: '노랑', value: 'yellow' },
                  { label: '초록', value: 'green' },
                ]}
              />
            </div>
          </div>
        </div>
      )}

      {/* 블록별 편집 폼 (bannerSlide는 섹션 공통 언어 탭·자동 번역 없이 부품 안 언어 탭만 사용 — D-45) */}
      {section.type === 'bannerSlide' ? (
        <SectionTabActiveContext.Provider value={true}>
          <div className="pge-lang-pane-body">
            <BlockEditorDispatcher
              key={section.id}
              section={section}
              lang={activeLang}
              onLangChange={onActiveLangChange}
              publishLangs={publishLangs}
              disabled={disabled}
              onChange={onChangeSection}
              allocItemId={allocItemId}
              getError={getError}
              errorLangs={errorLangs}
              sectionErrors={sectionErrors}
              errorItemIds={new Set<string>()}
              forceExpand={forceExpand}
            />
          </div>
        </SectionTabActiveContext.Provider>
      ) : (
        <LangTabs
          mode="translate"
          activeLang={activeLang}
          onActiveLangChange={onActiveLangChange}
          disabled={disabled}
          errorLangs={errorLangs}
          onTranslate={handleTranslateCurrent}
          translateExtra={(lang) => (
            <Button
              icon={<TranslationOutlined />}
              loading={translatingAllLang === lang.code}
              onClick={() => void handleTranslateAllClick(lang)}
            >
              전체 섹션 자동 번역
            </Button>
          )}
          render={(lang) => {
            const isActiveTab = lang.code === activeLang;
            const getTabError = (
              fieldKey: string,
              errLang?: LangCd | null
            ): string | undefined => {
              // 공통 필드(이미지·링크·옵션) 오류는 현재 보이는 탭 패널에만 그려 DOM 중복을 막는다
              if (errLang === null && !isActiveTab) {
                return undefined;
              }
              return getError(fieldKey, errLang);
            };

            const tabErrorItemIds = new Set<string>();
            for (const err of sectionErrors) {
              if (err.itemId && (err.lang === null || err.lang === lang.code)) {
                tabErrorItemIds.add(err.itemId);
              }
            }
            const showMockNotice =
              lang.code !== 'kr' &&
              Boolean(translatedFlags[`${section.id}:${lang.code}`]);

            return (
              <SectionTabActiveContext.Provider value={isActiveTab}>
                <div className="pge-lang-pane-body">
                  {showMockNotice && <MockTranslateNotice />}
                  <BlockEditorDispatcher
                    key={section.id}
                    section={section}
                    lang={lang.code}
                    disabled={disabled}
                    onChange={onChangeSection}
                    allocItemId={allocItemId}
                    getError={getTabError}
                    errorItemIds={tabErrorItemIds}
                    forceExpand={forceExpand}
                  />
                </div>
              </SectionTabActiveContext.Provider>
            );
          }}
        />
      )}

      {/* [D-45 · T52] 테마여행 목록 언어별 항목 편집 (옵션 아래 LangItemList) */}
      {section.type === 'themeList' && (
        <ThemeListItemsEditor
          key={`${section.id}:items`}
          section={section}
          lang={activeLang}
          onLangChange={onActiveLangChange}
          publishLangs={publishLangs}
          disabled={disabled}
          onChange={onChangeSection}
          allocItemId={allocItemId}
          getError={getError}
          errorLangs={itemErrorLangs}
          sectionErrors={itemSectionErrors}
          forceExpand={forceExpand}
        />
      )}
    </section>
  );
}
