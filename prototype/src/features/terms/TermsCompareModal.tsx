import { CloseOutlined } from '@ant-design/icons';
import { Button, Checkbox, Modal, Radio, Select, Tag } from 'antd';
import { useEffect, useId, useMemo, useState } from 'react';
import { TERMS_STATUS_LABELS, termsStatus, todayYmd } from '../../data/selectors';
import type { LangCd, NwdTermsVersion } from '../../data/types';
import { ymdToDate } from '../../lib/format';
import { getLangInfo, LANGS } from '../../lib/langs';
import { diffBlocks, splitBlocks, summarizeDiff } from '../../lib/termsDiff';

export type TermsCompareRight =
  | { id: string }
  | { draft: Partial<NwdTermsVersion>; label: string };

export type TermsCompareModalProps = {
  open: boolean;
  onClose: () => void;
  versions: NwdTermsVersion[];
  leftId: string | null;
  right: TermsCompareRight | null;
};

function getTitleByLang(
  v: Partial<NwdTermsVersion> | null | undefined,
  lang: LangCd
): string {
  if (!v) return '';
  const suffix = getLangInfo(lang).suffix;
  const raw = v[`TITLE_${suffix}` as keyof NwdTermsVersion];
  return typeof raw === 'string' ? raw.trim() : '';
}

function getContentByLang(
  v: Partial<NwdTermsVersion> | null | undefined,
  lang: LangCd
): string {
  if (!v) return '';
  const suffix = getLangInfo(lang).suffix;
  const raw = v[`CONTENT_${suffix}` as keyof NwdTermsVersion];
  return typeof raw === 'string' ? raw : '';
}

/**
 * TRM-01-P01 약관 버전 비교 팝업 (기획서 6.17절, trm.html TRM-01-P01)
 */
export function TermsCompareModal({
  open,
  onClose,
  versions,
  leftId,
  right,
}: TermsCompareModalProps) {
  const leftSelectId = useId();
  const rightSelectId = useId();

  const isDraftRight = Boolean(right && 'draft' in right);
  const initialRightId = right && 'id' in right ? right.id : null;

  const [selectedLeftId, setSelectedLeftId] = useState<string | null>(leftId);
  const [selectedRightId, setSelectedRightId] = useState<string | null>(initialRightId);
  const [lang, setLang] = useState<LangCd>('kr');
  const [onlyChanged, setOnlyChanged] = useState<boolean>(false);

  // 팝업을 열 때마다 언어 KO, '바뀐 부분만 보기' 해제 및 전달된 비교 대상으로 초기화
  useEffect(() => {
    if (!open) return;
    setSelectedLeftId(leftId);
    setSelectedRightId(right && 'id' in right ? right.id : null);
    setLang('kr');
    setOnlyChanged(false);
  }, [open, leftId, right]);

  const today = todayYmd();

  const sortedVersions = useMemo(
    () => [...versions].sort((a, b) => b.VERSION_NO - a.VERSION_NO),
    [versions]
  );

  const versionOptions = useMemo(
    () =>
      sortedVersions.map((v) => {
        const st = termsStatus(v, versions, today);
        return {
          value: v.TMVID,
          label: `v${v.VERSION_NO} · ${TERMS_STATUS_LABELS[st]}`,
        };
      }),
    [sortedVersions, versions, today]
  );

  const leftVersion = useMemo(
    () => versions.find((v) => v.TMVID === selectedLeftId) ?? null,
    [versions, selectedLeftId]
  );

  const rightVersion = useMemo(
    () =>
      !isDraftRight && selectedRightId
        ? versions.find((v) => v.TMVID === selectedRightId) ?? null
        : null,
    [isDraftRight, versions, selectedRightId]
  );

  const rightSource: Partial<NwdTermsVersion> | null = isDraftRight
    ? right && 'draft' in right
      ? right.draft
      : null
    : rightVersion;

  const isSameVersion =
    !isDraftRight && Boolean(selectedLeftId) && selectedLeftId === selectedRightId;

  const leftHeader = useMemo(() => {
    if (!leftVersion) return '-';
    const st = termsStatus(leftVersion, versions, today);
    return `v${leftVersion.VERSION_NO} · ${TERMS_STATUS_LABELS[st]} · 시행일 ${ymdToDate(leftVersion.EFFECT_DAY)}`;
  }, [leftVersion, versions, today]);

  const rightHeader = useMemo(() => {
    if (isDraftRight && right && 'draft' in right) {
      return right.label;
    }
    if (!rightVersion) return '-';
    const st = termsStatus(rightVersion, versions, today);
    return `v${rightVersion.VERSION_NO} · ${TERMS_STATUS_LABELS[st]} · 시행일 ${ymdToDate(rightVersion.EFFECT_DAY)}`;
  }, [isDraftRight, right, rightVersion, versions, today]);

  const leftTitle = getTitleByLang(leftVersion, lang);
  const rightTitle = getTitleByLang(rightSource, lang);
  const titleDiffers = !isSameVersion && leftTitle !== rightTitle;

  const leftBlocks = useMemo(
    () => splitBlocks(getContentByLang(leftVersion, lang)),
    [leftVersion, lang]
  );
  const rightBlocks = useMemo(
    () => splitBlocks(getContentByLang(rightSource, lang)),
    [rightSource, lang]
  );

  const diffRows = useMemo(
    () => diffBlocks(leftBlocks, rightBlocks),
    [leftBlocks, rightBlocks]
  );

  const summary = useMemo(() => summarizeDiff(diffRows), [diffRows]);
  const hasAnyDiff =
    summary.changed > 0 || summary.added > 0 || summary.removed > 0 || titleDiffers;

  const visibleRows = useMemo(
    () => (onlyChanged ? diffRows.filter((r) => r.kind !== 'same') : diffRows),
    [diffRows, onlyChanged]
  );

  const leftEmpty = leftBlocks.length === 0;
  const rightEmpty = rightBlocks.length === 0;

  return (
    <Modal
      title="약관 버전 비교"
      open={open}
      onCancel={onClose}
      width={920}
      centered
      destroyOnHidden
      closable={{ 'aria-label': '닫기' }}
      closeIcon={<CloseOutlined aria-label="닫기" />}
      footer={
        <div className="modal-footer-right">
          <Button onClick={onClose}>닫기</Button>
        </div>
      }
    >
      <div className="terms-cmp-wrap">
        {/* 위쪽 제어 줄: 왼쪽·오른쪽 버전, 언어, 바뀐 부분만 보기 */}
        <div className="terms-cmp-controls">
          <div className="terms-cmp-control-item">
            <label htmlFor={leftSelectId} className="terms-cmp-label">
              왼쪽 버전
            </label>
            <Select<string>
              id={leftSelectId}
              size="small"
              value={selectedLeftId ?? undefined}
              options={versionOptions}
              onChange={(val) => setSelectedLeftId(val)}
              style={{ width: 160 }}
            />
          </div>

          <div className="terms-cmp-control-item">
            {isDraftRight && right && 'draft' in right ? (
              <>
                <span className="terms-cmp-label">오른쪽 버전</span>
                <span className="terms-cmp-draft-label">{right.label}</span>
              </>
            ) : (
              <>
                <label htmlFor={rightSelectId} className="terms-cmp-label">
                  오른쪽 버전
                </label>
                <Select<string>
                  id={rightSelectId}
                  size="small"
                  value={selectedRightId ?? undefined}
                  options={versionOptions}
                  onChange={(val) => setSelectedRightId(val)}
                  style={{ width: 160 }}
                />
              </>
            )}
          </div>

          <div className="terms-cmp-control-item">
            <Radio.Group
              size="small"
              optionType="button"
              value={lang}
              aria-label="비교 언어"
              onChange={(e) => setLang(e.target.value as LangCd)}
              options={LANGS.map((l) => ({ value: l.code, label: l.tab }))}
            />
          </div>

          <div className="terms-cmp-control-item">
            <Checkbox
              checked={onlyChanged}
              onChange={(e) => setOnlyChanged(e.target.checked)}
            >
              바뀐 부분만 보기
            </Checkbox>
          </div>
        </div>

        {/* 요약 줄 */}
        <div className="terms-cmp-summary" role="status">
          {isSameVersion ? (
            <span>같은 버전입니다.</span>
          ) : !hasAnyDiff ? (
            <span>바뀐 내용이 없습니다.</span>
          ) : (
            <span>
              변경 <strong>{summary.changed}</strong> · 추가{' '}
              <strong>{summary.added}</strong> · 삭제{' '}
              <strong>{summary.removed}</strong>
            </span>
          )}
        </div>

        {/* 두 칸 비교 표 */}
        <div className="terms-cmp-scroll">
          <table className="terms-cmp-table">
            <colgroup>
              <col style={{ width: '50%' }} />
              <col style={{ width: '50%' }} />
            </colgroup>
            <thead>
              <tr>
                <th>{leftHeader}</th>
                <th>{rightHeader}</th>
              </tr>
            </thead>
            <tbody>
              {/* 제목 줄 */}
              <tr className="terms-cmp-title-row">
                <td className={titleDiffers ? 'terms-cmp-chg' : undefined}>
                  {titleDiffers && (
                    <Tag className="terms-cmp-tag terms-cmp-tag-chg">변경</Tag>
                  )}
                  <span className={leftTitle ? 'terms-cmp-title-text' : 'terms-cmp-empty'}>
                    {leftTitle || '-'}
                  </span>
                </td>
                <td className={titleDiffers ? 'terms-cmp-chg' : undefined}>
                  {titleDiffers && (
                    <Tag className="terms-cmp-tag terms-cmp-tag-chg">변경</Tag>
                  )}
                  <span className={rightTitle ? 'terms-cmp-title-text' : 'terms-cmp-empty'}>
                    {rightTitle || '-'}
                  </span>
                </td>
              </tr>

              {/* 본문 문단 줄 */}
              {leftEmpty && rightEmpty ? (
                <tr>
                  <td className="terms-cmp-empty-col">
                    <span className="terms-cmp-empty">등록된 내용이 없습니다.</span>
                  </td>
                  <td className="terms-cmp-empty-col">
                    <span className="terms-cmp-empty">등록된 내용이 없습니다.</span>
                  </td>
                </tr>
              ) : !leftEmpty && rightEmpty ? (
                visibleRows.map((row, idx) => (
                  <tr key={`del-${idx}`}>
                    <td className="terms-cmp-del">
                      <Tag className="terms-cmp-tag terms-cmp-tag-del">삭제</Tag>
                      <span className="terms-cmp-del-text">{row.left}</span>
                    </td>
                    {idx === 0 && (
                      <td
                        rowSpan={visibleRows.length}
                        className="terms-cmp-empty-col"
                      >
                        <span className="terms-cmp-empty">등록된 내용이 없습니다.</span>
                      </td>
                    )}
                  </tr>
                ))
              ) : leftEmpty && !rightEmpty ? (
                visibleRows.map((row, idx) => (
                  <tr key={`add-${idx}`}>
                    {idx === 0 && (
                      <td
                        rowSpan={visibleRows.length}
                        className="terms-cmp-empty-col"
                      >
                        <span className="terms-cmp-empty">등록된 내용이 없습니다.</span>
                      </td>
                    )}
                    <td className="terms-cmp-add">
                      <Tag className="terms-cmp-tag terms-cmp-tag-add">추가</Tag>
                      <span>{row.right}</span>
                    </td>
                  </tr>
                ))
              ) : visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={2} className="terms-cmp-empty-col">
                    <span className="terms-cmp-empty">바뀐 내용이 없습니다.</span>
                  </td>
                </tr>
              ) : (
                visibleRows.map((row, idx) => {
                  if (row.kind === 'same') {
                    return (
                      <tr key={`same-${idx}`}>
                        <td>{row.left}</td>
                        <td>{row.right}</td>
                      </tr>
                    );
                  }
                  if (row.kind === 'changed') {
                    return (
                      <tr key={`chg-${idx}`}>
                        <td className="terms-cmp-chg">
                          <Tag className="terms-cmp-tag terms-cmp-tag-chg">변경</Tag>
                          <span>{row.left}</span>
                        </td>
                        <td className="terms-cmp-chg">
                          <Tag className="terms-cmp-tag terms-cmp-tag-chg">변경</Tag>
                          <span>{row.right}</span>
                        </td>
                      </tr>
                    );
                  }
                  if (row.kind === 'added') {
                    return (
                      <tr key={`add-${idx}`}>
                        <td className="terms-cmp-void" aria-label="없음" />
                        <td className="terms-cmp-add">
                          <Tag className="terms-cmp-tag terms-cmp-tag-add">추가</Tag>
                          <span>{row.right}</span>
                        </td>
                      </tr>
                    );
                  }
                  return (
                    <tr key={`rem-${idx}`}>
                      <td className="terms-cmp-del">
                        <Tag className="terms-cmp-tag terms-cmp-tag-del">삭제</Tag>
                        <span className="terms-cmp-del-text">{row.left}</span>
                      </td>
                      <td className="terms-cmp-void" aria-label="없음" />
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}
