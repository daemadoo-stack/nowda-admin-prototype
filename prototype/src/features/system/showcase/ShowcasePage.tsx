import { Button, Card, Input, type InputRef } from 'antd';
import { useId, useMemo, useRef, useState } from 'react';
import {
  confirmUnsaved,
  getMessageApi,
  getModalApi,
  useUnsavedGuard,
} from '../../../app/unsaved';
import { ByteLimitInput } from '../../../components/ByteLimitInput';
import { ContentSearchModal } from '../../../components/ContentSearchModal';
import { FormFooter } from '../../../components/FormFooter';
import { ImageUpload } from '../../../components/ImageUpload';
import { LangTabs, MockTranslateNotice } from '../../../components/LangTabs';
import { PagePanel } from '../../../components/PagePanel';
import { PartnerSearchModal } from '../../../components/PartnerSearchModal';
import { RecordIdRow } from '../../../components/RecordIdRow';
import { SaveButton, useSaveState } from '../../../components/SaveButton';
import { SortableList } from '../../../components/SortableList';
import { WebEditor } from '../../../components/WebEditor';
import { YmdRangeInput } from '../../../components/YmdRangeInput';
import { YnRadio } from '../../../components/YnRadio';
import { useDb } from '../../../data/db';
import { buildContentsMap, partnerDisplayName } from '../../../data/selectors';
import type { LangCd, MockVjContent, VjDgtPartner, YN } from '../../../data/types';
import type { LangInfo } from '../../../lib/langs';
import { requiredMsg } from '../../../lib/messages';
import { mockTranslate } from '../../../lib/translateMock';

function confirmOverwrite(): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    getModalApi().confirm({
      title: null,
      icon: null,
      content: '기존 내용을 덮어씁니다. 계속할까요?',
      cancelText: '취소',
      okText: '확인',
      centered: true,
      onOk: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}

function ValueBox({ value }: { value: unknown }) {
  return (
    <div className="showcase-value-box">
      <span className="showcase-value-label">현재 값:</span>{' '}
      {JSON.stringify(value)}
    </div>
  );
}

/**
 * SYS-08 공통 컴포넌트 견본 [프로토타입 전용] (기획서 6.16절, sys.html SYS-08)
 * - T04 입력 계열 컴포넌트 12종을 한 화면에서 시험
 * - 견본 값은 업무 테이블에 저장하지 않음(ImageUpload 메타만 NWD_FILE에 기록)
 */
export function ShowcasePage() {
  const contents = useDb((s) => s.tables.MOCK_VJ_CONTENTS);
  const contentsMap = useMemo(() => buildContentsMap(contents), [contents]);

  // 1. ByteLimitInput (200바이트)
  const [byteText, setByteText] = useState<string>('');

  // 2. YnRadio
  const [ynValue, setYnValue] = useState<YN>('y');

  // 3. YmdRangeInput
  const [ymdRange, setYmdRange] = useState<{ start: string | null; end: string | null }>({
    start: null,
    end: null,
  });

  // 4. ImageUpload (권장 1920×758)
  const [imagePath, setImagePath] = useState<string | null>(null);

  // 5. WebEditor
  const [editorHtml, setEditorHtml] = useState<string>('');

  // 6. LangTabs copy
  const [copyValues, setCopyValues] = useState<Record<LangCd, string | null>>({
    kr: '',
    en: null,
    jp: null,
    cn: null,
    zh: null,
  });

  // 7. LangTabs translate
  const [translateValues, setTranslateValues] = useState<Record<LangCd, string>>({
    kr: '',
    en: '',
    jp: '',
    cn: '',
    zh: '',
  });
  const [translatedLangs, setTranslatedLangs] = useState<Partial<Record<LangCd, boolean>>>({});

  // 8. ContentSearchModal (CMN-P01)
  const [contentModalOpen, setContentModalOpen] = useState(false);
  const [selectedContent, setSelectedContent] = useState<Pick<
    MockVjContent,
    'CONTENTSID' | 'TITLE_KR'
  > | null>(null);

  // 9. PartnerSearchModal (CMN-P02)
  const [partnerSingleOpen, setPartnerSingleOpen] = useState(false);
  const [partnerMultiOpen, setPartnerMultiOpen] = useState(false);
  const [singlePartner, setSinglePartner] = useState<VjDgtPartner | null>(null);
  const [multiPartners, setMultiPartners] = useState<VjDgtPartner[]>([]);

  // 10. SortableList (항목 A~E)
  const [sortItems, setSortItems] = useState<string[]>(['A', 'B', 'C', 'D', 'E']);

  // 11. 폼 견본 (RecordIdRow · FormFooter · SaveButton · useUnsavedGuard)
  const sampleNameId = useId();
  const sampleInputRef = useRef<InputRef>(null);
  const [sampleName, setSampleName] = useState<string>('');
  const [savedSampleName, setSavedSampleName] = useState<string>('');
  const [sampleNameError, setSampleNameError] = useState<string | null>(null);
  const saveState = useSaveState();

  const sampleDirty = sampleName !== savedSampleName;
  useUnsavedGuard(sampleDirty);

  // 12. LangTabs 오류 표시 견본 (R-07)
  const [errorLangs, setErrorLangs] = useState<LangCd[]>([]);
  const [errorActiveLang, setErrorActiveLang] = useState<LangCd>('kr');
  const [errorDemoValues, setErrorDemoValues] = useState<Record<LangCd, string>>({
    kr: '',
    en: '',
    jp: '',
    cn: '',
    zh: '',
  });

  const handleCopyRegister = (lang: LangInfo) => {
    setCopyValues((prev) => ({
      ...prev,
      [lang.code]: prev.kr ?? '',
    }));
  };

  const handleTranslate = async (lang: LangInfo) => {
    if (!translateValues.kr.trim()) {
      getMessageApi().warning('국문 내용을 먼저 입력하세요.');
      return;
    }
    if (translateValues[lang.code].trim()) {
      const ok = await confirmOverwrite();
      if (!ok) return;
    }
    const result = await mockTranslate(translateValues.kr, lang.code);
    setTranslateValues((prev) => ({
      ...prev,
      [lang.code]: result,
    }));
    setTranslatedLangs((prev) => ({
      ...prev,
      [lang.code]: true,
    }));
  };

  const handleSampleNameChange = (next: string) => {
    setSampleName(next);
    setSampleNameError(null);
    saveState.reset();
  };

  const handleSampleSave = () => {
    if (!sampleName.trim()) {
      setSampleNameError(requiredMsg('견본 이름', 'input'));
      saveState.setInvalid();
      sampleInputRef.current?.focus();
      sampleInputRef.current?.input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setSampleNameError(null);
    setSavedSampleName(sampleName);
    saveState.setSaved();
  };

  const handleSampleCancel = async () => {
    if (sampleDirty) {
      const ok = await confirmUnsaved('move');
      if (!ok) return;
    }
    setSampleName('');
    setSavedSampleName('');
    setSampleNameError(null);
    saveState.reset();
  };

  const handleShowLangErrors = () => {
    setErrorLangs(['en', 'jp']);
    setErrorActiveLang('en');
  };

  const partnerSelectionValue = {
    single: singlePartner ? singlePartner.PARTNERID : null,
    multiple: multiPartners.map((p) => p.PARTNERID),
  };

  const formatMultiPartnersText = () => {
    if (multiPartners.length === 0) return '없음';
    const firstName = partnerDisplayName(multiPartners[0], contentsMap);
    if (multiPartners.length === 1) {
      return `${firstName} (${multiPartners[0].PARTNERID})`;
    }
    return `${firstName} 외 ${multiPartners.length - 1}곳`;
  };

  return (
    <PagePanel title="공통 컴포넌트 견본">
      <div className="showcase-grid">
        {/* 1. ByteLimitInput */}
        <Card size="small" title="1. ByteLimitInput (200바이트)" className="showcase-card">
          <ByteLimitInput
            value={byteText}
            onChange={setByteText}
            maxBytes={200}
            placeholder="글자를 입력하세요 (예: 가나다abc)"
            aria-label="바이트 제한 입력"
          />
          <ValueBox value={byteText} />
        </Card>

        {/* 2. YnRadio */}
        <Card size="small" title="2. YnRadio" className="showcase-card">
          <YnRadio
            value={ynValue}
            onChange={setYnValue}
            aria-label="사용여부 라디오"
          />
          <ValueBox value={ynValue} />
        </Card>

        {/* 3. YmdRangeInput */}
        <Card size="small" title="3. YmdRangeInput" className="showcase-card">
          <YmdRangeInput
            start={ymdRange.start}
            end={ymdRange.end}
            onChange={(start, end) => setYmdRange({ start, end })}
          />
          <ValueBox value={ymdRange} />
        </Card>

        {/* 4. ImageUpload */}
        <Card size="small" title="4. ImageUpload (권장 1920×758)" className="showcase-card">
          <ImageUpload
            value={imagePath}
            onChange={setImagePath}
            recommend={{ width: 1920, height: 758 }}
          />
          <ValueBox value={imagePath} />
        </Card>

        {/* 5. WebEditor */}
        <Card size="small" title="5. WebEditor" className="showcase-card is-wide">
          <WebEditor value={editorHtml} onChange={setEditorHtml} minHeight={160} />
          <ValueBox value={editorHtml} />
        </Card>

        {/* 6. LangTabs copy */}
        <Card size="small" title="6. LangTabs copy" className="showcase-card">
          <LangTabs
            mode="copy"
            registered={{
              kr: true,
              en: copyValues.en !== null,
              jp: copyValues.jp !== null,
              cn: copyValues.cn !== null,
              zh: copyValues.zh !== null,
            }}
            canRegister={Boolean(copyValues.kr && copyValues.kr.trim())}
            onRegister={handleCopyRegister}
            render={(lang) => (
              <Input
                aria-label={`copy ${lang.tab} 제목`}
                placeholder={
                  lang.code === 'kr'
                    ? '국문 제목을 입력하세요'
                    : `${lang.name} 제목을 입력하세요`
                }
                value={copyValues[lang.code] ?? ''}
                onChange={(e) =>
                  setCopyValues((prev) => ({
                    ...prev,
                    [lang.code]: e.target.value,
                  }))
                }
              />
            )}
          />
          <ValueBox value={copyValues} />
        </Card>

        {/* 7. LangTabs translate */}
        <Card size="small" title="7. LangTabs translate" className="showcase-card">
          <LangTabs
            mode="translate"
            onTranslate={handleTranslate}
            render={(lang) => (
              <div>
                {lang.code !== 'kr' && translatedLangs[lang.code] && <MockTranslateNotice />}
                <Input
                  aria-label={`translate ${lang.tab} 내용`}
                  placeholder={
                    lang.code === 'kr'
                      ? '국문 내용을 입력하세요 (예: 감귤 체험)'
                      : `${lang.name} 내용`
                  }
                  value={translateValues[lang.code]}
                  onChange={(e) =>
                    setTranslateValues((prev) => ({
                      ...prev,
                      [lang.code]: e.target.value,
                    }))
                  }
                />
              </div>
            )}
          />
          <ValueBox value={translateValues} />
        </Card>

        {/* 8. ContentSearchModal */}
        <Card size="small" title="8. ContentSearchModal (CMN-P01)" className="showcase-card">
          <div className="showcase-modal-triggers">
            <Button onClick={() => setContentModalOpen(true)}>장소 검색</Button>
          </div>
          <div className="showcase-selection-summary">
            선택한 콘텐츠:{' '}
            {selectedContent ? (
              <>
                <span className="mono-text">{selectedContent.CONTENTSID}</span>{' '}
                {selectedContent.TITLE_KR}
              </>
            ) : (
              '없음'
            )}
          </div>
          <ValueBox value={selectedContent} />
        </Card>

        {/* 9. PartnerSearchModal */}
        <Card size="small" title="9. PartnerSearchModal (CMN-P02)" className="showcase-card">
          <div className="showcase-modal-triggers">
            <div className="showcase-trigger-group" data-mode="single">
              <Button onClick={() => setPartnerSingleOpen(true)}>제휴처 검색</Button>
              <span className="showcase-trigger-mode">1건</span>
            </div>
            <div className="showcase-trigger-group" data-mode="multiple">
              <Button onClick={() => setPartnerMultiOpen(true)}>제휴처 검색</Button>
              <span className="showcase-trigger-mode">여러 건</span>
            </div>
          </div>
          <div className="showcase-selection-summary">
            <div>
              선택한 제휴처(1건):{' '}
              {singlePartner
                ? `${partnerDisplayName(singlePartner, contentsMap)} (${singlePartner.PARTNERID})`
                : '없음'}
            </div>
            <div>선택한 제휴처(여러 건): {formatMultiPartnersText()}</div>
          </div>
          <ValueBox value={partnerSelectionValue} />
        </Card>

        {/* 10. SortableList */}
        <Card size="small" title="10. SortableList (항목 A~E)" className="showcase-card">
          <SortableList
            items={sortItems}
            getId={(item) => item}
            renderItem={(item) => <span>{item}</span>}
            onChange={setSortItems}
          />
          <ValueBox value={sortItems} />
        </Card>

        {/* 11. 폼 견본 */}
        <Card
          size="small"
          title="11. 폼 견본 (RecordIdRow · FormFooter · SaveButton)"
          className="showcase-card"
        >
          <div>
            <RecordIdRow value={null} label="ID" />
            <div className="showcase-form-field">
              <label htmlFor={sampleNameId} className="showcase-form-label is-required">
                견본 이름
              </label>
              <Input
                ref={sampleInputRef}
                id={sampleNameId}
                value={sampleName}
                status={sampleNameError ? 'error' : undefined}
                placeholder="견본 이름을 입력하세요"
                onChange={(e) => handleSampleNameChange(e.target.value)}
              />
              {sampleNameError && (
                <div className="field-error-text" role="alert">
                  {sampleNameError}
                </div>
              )}
            </div>
            <FormFooter>
              <Button onClick={() => void handleSampleCancel()}>취소</Button>
              <SaveButton state={saveState.state} onClick={handleSampleSave} />
            </FormFooter>
          </div>
          <ValueBox value={{ name: sampleName }} />
        </Card>

        {/* 12. LangTabs 오류 표시 견본 */}
        <Card
          size="small"
          title="12. LangTabs 오류 표시 견본"
          className="showcase-card is-wide"
        >
          <div className="showcase-error-actions">
            <Button onClick={handleShowLangErrors}>오류 표시</Button>
          </div>
          <LangTabs
            mode="plain"
            errorLangs={errorLangs}
            activeLang={errorActiveLang}
            onActiveLangChange={setErrorActiveLang}
            render={(lang) => {
              const hasErr = errorLangs.includes(lang.code);
              return (
                <div className="showcase-form-field">
                  <Input
                    aria-label={`오류 표시 견본 ${lang.tab}`}
                    placeholder={`${lang.name} 입력란`}
                    status={hasErr ? 'error' : undefined}
                    value={errorDemoValues[lang.code]}
                    onChange={(e) => {
                      const val = e.target.value;
                      setErrorDemoValues((prev) => ({ ...prev, [lang.code]: val }));
                      if (hasErr && val.trim()) {
                        setErrorLangs((prev) => prev.filter((c) => c !== lang.code));
                      }
                    }}
                  />
                  {hasErr && (
                    <div className="field-error-text" role="alert">
                      {lang.tab} 항목을 입력하세요.
                    </div>
                  )}
                </div>
              );
            }}
          />
          <ValueBox value={{ errorLangs, activeLang: errorActiveLang }} />
        </Card>
      </div>

      {/* CMN-P01 비짓제주 콘텐츠 검색 팝업 */}
      <ContentSearchModal
        open={contentModalOpen}
        onClose={() => setContentModalOpen(false)}
        onSelect={(content) =>
          setSelectedContent({
            CONTENTSID: content.CONTENTSID,
            TITLE_KR: content.TITLE_KR,
          })
        }
      />

      {/* CMN-P02 제휴처 검색 팝업 (1건) */}
      <PartnerSearchModal
        open={partnerSingleOpen}
        onClose={() => setPartnerSingleOpen(false)}
        onSelect={(picked) => setSinglePartner(picked[0] ?? null)}
      />

      {/* CMN-P02 제휴처 검색 팝업 (여러 건) */}
      <PartnerSearchModal
        open={partnerMultiOpen}
        onClose={() => setPartnerMultiOpen(false)}
        multiple
        onSelect={(picked) => setMultiPartners(picked)}
      />
    </PagePanel>
  );
}
