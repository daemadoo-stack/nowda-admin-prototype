import type { CSSProperties, ReactNode } from 'react';
import type { L10n, PageSection } from '../../../../data/pageSchema';
import type { DbTables, LangCd } from '../../../../data/types';
import { useFileUrl } from '../../../../lib/fileStore';
import { getLangInfo } from '../../../../lib/langs';

export type PreviewDevice = 'pc' | 'mobile';

export type BlockRenderProps<S extends PageSection = PageSection, D = unknown> = {
  section: S;
  lang: LangCd;
  device: PreviewDevice;
  /** 게시 언어 여부 (기본 true). false면 비어 있는 문구를 국문으로 대체 */
  isPublishLang?: boolean;
  /** 데이터 연결 블록의 조회 결과 */
  data?: D[];
  /** 데이터 연결 블록이 연결 콘텐츠 조회 및 정렬 전환에 쓰는 테이블 참조 */
  tables?: DbTables;
};

export type PickedText = {
  text: string;
  missing: boolean;
};

/**
 * 문구 값 고르기 (T20 §1):
 * - lang 값이 있으면 그 값
 * - 비었고 isPublishLang이면:
 *   - required가 true면 빨간 점선 상자 `({탭 이름} 문구 없음)`
 *   - optional(required=false)이면 null (렌더 생략)
 * - 비었고 isPublishLang이 false면 국문 값(없으면 null)
 */
export function pickText(
  l10n: L10n,
  lang: LangCd,
  isPublishLang: boolean,
  required = true
): PickedText | null {
  const direct = l10n[lang]?.trim();
  if (direct) {
    return { text: l10n[lang]!, missing: false };
  }
  if (!isPublishLang) {
    const kr = l10n.kr?.trim();
    if (kr) {
      return { text: l10n.kr!, missing: false };
    }
    return null;
  }
  if (!required) {
    return null;
  }
  return {
    text: `(${getLangInfo(lang).tab} 문구 없음)`,
    missing: true,
  };
}

/** plain text string 추출 (alt 등 속성용) */
export function pickPlainText(
  l10n: L10n,
  lang: LangCd,
  isPublishLang: boolean,
  fallback = ''
): string {
  const picked = pickText(l10n, lang, isPublishLang, false);
  if (picked && !picked.missing) return picked.text;
  return l10n.kr?.trim() || fallback;
}

export function RenderText({
  picked,
  className,
  multiline = false,
}: {
  picked: PickedText | null;
  className?: string;
  multiline?: boolean;
}) {
  if (!picked) return null;
  if (picked.missing) {
    return (
      <span className={`pge-pv-missing${className ? ` ${className}` : ''}`}>
        {picked.text}
      </span>
    );
  }
  return (
    <span
      className={`${multiline ? 'pge-pv-preline' : ''}${className ? ` ${className}` : ''}`.trim() || undefined}
    >
      {picked.text}
    </span>
  );
}

/**
 * 공통 섹션 상자:
 * - 폭 100%, 안쪽 여백 PC 48px · 모바일 24px (fullBleed면 여백 없음)
 * - 배경 white = 흰색, tint = 옅은 회색, dark = 어두운 색(글자 흰색), yellow = 옅은 노랑, green = 옅은 초록
 * - 소개 문단에 배경 이미지가 있으면 섹션 전체에 깔고 어두운 막 + 흰 글자(배경 색은 안 보임)
 *   '이미지 위 글자'가 dark면 막 없이 그림만 깔고 어두운 글자(is-bg-text-dark)
 */
export function SectionShell({
  section,
  device,
  fullBleed = false,
  children,
}: {
  section: PageSection;
  device: PreviewDevice;
  fullBleed?: boolean;
  children: ReactNode;
}) {
  const bgImagePath = section.type === 'intro' ? section.backgroundImage : null;
  const bgImageUrl = useFileUrl(bgImagePath);
  // 경로가 있고 그림 주소도 얻었을 때만 배경 그림 모드(못 찾으면 배경 색 기준 글자색)
  const hasBgImage = Boolean(bgImagePath && bgImageUrl);
  const darkText =
    hasBgImage && section.type === 'intro' && section.backgroundTextTone === 'dark';
  const classes = [
    'pge-pv-section',
    `is-${device}`,
    `is-${section.background}`,
    hasBgImage ? 'has-bg-image' : '',
    darkText ? 'is-bg-text-dark' : '',
    fullBleed ? 'is-fullbleed' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const style: CSSProperties | undefined =
    hasBgImage
      ? {
          backgroundImage: darkText
            ? `url("${bgImageUrl}")`
            : `linear-gradient(rgba(0, 0, 0, 0.45), rgba(0, 0, 0, 0.45)), url("${bgImageUrl}")`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }
      : undefined;

  return (
    <section
      className={classes}
      data-section-id={section.id}
      data-block-type={section.type}
      data-device={device}
      style={style}
    >
      {fullBleed ? children : <div className="pge-pv-inner">{children}</div>}
    </section>
  );
}

export function EmptyDataNotice() {
  return (
    <div className="pge-pv-empty-data" role="status">
      표시할 데이터가 없습니다. 사용자 페이지에서는 이 섹션이 보이지 않습니다.
    </div>
  );
}
