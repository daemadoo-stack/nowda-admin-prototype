import { InfoCircleOutlined, TranslationOutlined } from '@ant-design/icons';
import { Button, Tabs } from 'antd';
import type { ReactNode } from 'react';
import { useState } from 'react';
import type { LangCd } from '../data/types';
import { LANGS, type LangInfo } from '../lib/langs';

export type LangTabsMode = 'copy' | 'translate' | 'plain';

type LangTabsBaseProps = {
  mode: LangTabsMode;
  render: (lang: LangInfo) => ReactNode;
  registered?: Partial<Record<LangCd, boolean>>;
  canRegister?: boolean;
  onRegister?: (lang: LangInfo) => void;
  onTranslate?: (lang: LangInfo) => Promise<void>;
  translateExtra?: (lang: LangInfo) => ReactNode;
  disabled?: boolean;
  errorLangs?: LangCd[];
};

/**
 * 바깥에서 열린 탭을 제어할 때는 `activeLang`과 `onActiveLangChange` 두 속성을 함께 쓴다.
 * - 두 속성을 모두 주면 제어 모드(`activeLang`을 항상 열린 탭으로 사용)
 * - `activeLang`을 주지 않으면 비제어 모드(컴포넌트 내부 상태로 탭 전환)
 */
type LangTabsControlProps =
  | {
      /** 바깥에서 열린 탭 지정. 반드시 `onActiveLangChange`와 두 속성을 함께 쓴다. */
      activeLang: LangCd;
      /** 탭 전환 콜백. `activeLang` 제어 모드에서는 두 속성을 함께 쓴다. */
      onActiveLangChange: (lang: LangCd) => void;
    }
  | {
      activeLang?: undefined;
      onActiveLangChange?: (lang: LangCd) => void;
    };

export type LangTabsProps = LangTabsBaseProps & LangTabsControlProps;

export const MOCK_TRANSLATE_NOTICE_TEXT =
  '모의 번역 결과입니다. 실제 번역 API는 연결되어 있지 않습니다. 검수 후 저장하세요.';

/** 모의 자동 번역 완료 후 탭 안에 표시하는 노란 안내 배너 (기획서 4.7절·CR-17) */
export function MockTranslateNotice() {
  return (
    <div className="mock-translate-notice" role="status">
      <InfoCircleOutlined />
      <span>{MOCK_TRANSLATE_NOTICE_TEXT}</span>
    </div>
  );
}

/**
 * 다국어 탭 컴포넌트 (기획서 4.5절 R-07, 4.6절, 4.7절, 6.3절, CR-17)
 * - KO · EN · JP · ZH_CN · ZH_TW 5개 고정 (말레이시아어 없음)
 * - plain: 탭마다 render(lang)
 * - copy: 미등록 외국어 탭은 안내 + [등록], canRegister=false면 비활성 + "국문을 먼저 입력하세요"
 * - translate: 외국어 탭 위 [국문에서 자동 번역] (로딩 상태 관리) + render(lang)
 * - errorLangs에 든 언어는 탭 이름 옆 빨간 점(aria-label '오류 있음')
 * - 바깥에서 열린 탭을 제어할 때는 `activeLang`과 `onActiveLangChange` 두 속성을 함께 쓴다.
 */
export function LangTabs({
  mode,
  render,
  registered,
  canRegister = true,
  onRegister,
  onTranslate,
  translateExtra,
  disabled = false,
  errorLangs,
  activeLang,
  onActiveLangChange,
}: LangTabsProps) {
  const isControlled = activeLang !== undefined;
  const [innerLang, setInnerLang] = useState<LangCd>('kr');
  const [translatingMap, setTranslatingMap] = useState<Partial<Record<LangCd, boolean>>>({});

  const currentLang: LangCd = isControlled ? activeLang : innerLang;

  const handleTabChange = (key: string) => {
    const next = key as LangCd;
    if (!isControlled) {
      setInnerLang(next);
    }
    onActiveLangChange?.(next);
  };

  const handleTranslateClick = async (lang: LangInfo) => {
    if (!onTranslate || disabled || translatingMap[lang.code]) return;
    setTranslatingMap((prev) => ({ ...prev, [lang.code]: true }));
    try {
      await onTranslate(lang);
    } finally {
      setTranslatingMap((prev) => ({ ...prev, [lang.code]: false }));
    }
  };

  const items = LANGS.map((lang) => {
    const hasError = Boolean(errorLangs?.includes(lang.code));
    const isForeign = lang.code !== 'kr';
    const isRegistered = !isForeign || Boolean(registered?.[lang.code]);
    const isTranslating = Boolean(translatingMap[lang.code]);

    let content: ReactNode;
    if (mode === 'copy' && isForeign && !isRegistered) {
      content = (
        <div className="lang-copy-empty">
          <p className="lang-copy-empty-text">등록된 내용이 없습니다.</p>
          {!disabled && (
            <div className="lang-copy-empty-actions">
              <Button
                disabled={!canRegister}
                onClick={() => onRegister?.(lang)}
              >
                등록
              </Button>
              {!canRegister && (
                <span className="lang-copy-empty-hint">국문을 먼저 입력하세요</span>
              )}
            </div>
          )}
        </div>
      );
    } else if (mode === 'translate' && isForeign) {
      content = (
        <div className="lang-translate-pane">
          {!disabled && (
            <div className="lang-translate-toolbar">
              <Button
                icon={<TranslationOutlined />}
                loading={isTranslating}
                onClick={() => void handleTranslateClick(lang)}
              >
                국문에서 자동 번역
              </Button>
              {translateExtra?.(lang)}
            </div>
          )}
          {render(lang)}
        </div>
      );
    } else {
      content = render(lang);
    }

    return {
      key: lang.code,
      label: (
        <span className="lang-tab-label">
          <span>{lang.tab}</span>
          {hasError && (
            <span
              className="lang-tab-error-dot"
              aria-label="오류 있음"
              title="오류 있음"
            />
          )}
        </span>
      ),
      children: <div className="lang-tab-body">{content}</div>,
    };
  });

  return (
    <Tabs
      type="card"
      size="small"
      className="lang-tabs"
      activeKey={currentLang}
      onChange={handleTabChange}
      items={items}
    />
  );
}
