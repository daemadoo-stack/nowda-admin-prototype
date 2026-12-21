import { InputNumber, Radio } from 'antd';
import { useId } from 'react';
import { ByteLimitInput } from '../../../../components/ByteLimitInput';
import { ImageUpload } from '../../../../components/ImageUpload';
import { YmdRangeInput } from '../../../../components/YmdRangeInput';
import {
  normalizeLangItems,
  type BannerItem,
  type BannerSlideSection,
} from '../../../../data/pageSchema';
import type { LangCd, LinkTarget } from '../../../../data/types';
import {
  BANNER_ITEM_MAX,
  createBannerItem,
  makeErrorDomKey,
  PAGE_IMAGE_FORMATS,
} from '../defs';
import { FieldRow, LinkInput, makePositiveIntKeyDown } from '../fields';
import { LangItemList } from './LangItemList';
import type { BlockEditorProps } from './types';

const BANNER_EMPTY_MSG =
  '등록된 배너가 없습니다. 이 언어 사용자 페이지에서는 이 섹션이 보이지 않습니다.';
const BANNER_DELETE_CONFIRM_MSG =
  '배너를 삭제할까요? 저장하면 작성 중 내용에서 빠지고, 이미 게시한 내용은 게시 이력에 남습니다.';

type BannerItemFieldsProps = {
  sectionId: string;
  lang: LangCd;
  item: BannerItem;
  disabled: boolean;
  getError: (fieldKey: string, lang?: LangCd | null) => string | undefined;
  onPatch: (patch: Partial<BannerItem>) => void;
};

function BannerItemFields({
  sectionId,
  lang,
  item,
  disabled,
  getError,
  onPatch,
}: BannerItemFieldsProps) {
  const nameId = useId();
  const subtitleId = useId();
  const startId = useId();
  const endId = useId();

  const nameErr = getError(`langItems.${item.id}.name`, lang);
  const subtitleErr = getError(`langItems.${item.id}.subtitle`, lang);
  const imageErr = getError(`langItems.${item.id}.image`, lang);
  const startErr = getError(`langItems.${item.id}.startDate`, lang);
  const endErr = getError(`langItems.${item.id}.endDate`, lang);
  const periodErr = getError(`langItems.${item.id}.period`, lang);
  const linkErr = getError(`langItems.${item.id}.linkUrl`, lang);

  return (
    <div className="sys-form-table">
      <FieldRow
        label="배너명"
        htmlFor={nameId}
        required
        error={nameErr}
        errorKey={makeErrorDomKey(sectionId, `langItems.${item.id}.name`, lang)}
      >
        <ByteLimitInput
          id={nameId}
          value={item.name}
          onChange={(name) => onPatch({ name })}
          maxBytes={200}
          disabled={disabled}
          status={nameErr ? 'error' : undefined}
        />
      </FieldRow>

      <FieldRow
        label="배너 서브타이틀"
        htmlFor={subtitleId}
        help="메인 배너 제목 아래 한 줄로 노출"
        error={subtitleErr}
        errorKey={makeErrorDomKey(
          sectionId,
          `langItems.${item.id}.subtitle`,
          lang
        )}
      >
        <ByteLimitInput
          id={subtitleId}
          value={item.subtitle ?? ''}
          onChange={(val) => onPatch({ subtitle: val === '' ? null : val })}
          maxBytes={200}
          disabled={disabled}
          status={subtitleErr ? 'error' : undefined}
        />
      </FieldRow>

      <FieldRow
        label="배너 이미지"
        required
        help="모바일은 가운데 기준 375×294 비율로 잘립니다."
        error={imageErr}
        errorKey={makeErrorDomKey(
          sectionId,
          `langItems.${item.id}.image`,
          lang
        )}
      >
        <ImageUpload
          value={item.image}
          onChange={(image) => onPatch({ image })}
          accept={PAGE_IMAGE_FORMATS}
          maxSizeMB={5}
          recommend={{
            width: 1920,
            height: 758,
            note: 'jpg, png, webp, svg · 최대 5MB',
          }}
          disabled={disabled}
          status={imageErr ? 'error' : undefined}
        />
      </FieldRow>

      <FieldRow
        label="노출 시작일 / 종료일"
        htmlFor={startId}
        required
        help="기간이 지나면 다시 게시하지 않아도 사용자 페이지에서 빠집니다."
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

      <LinkInput
        label="링크"
        value={item.linkUrl}
        onChange={(val) => onPatch({ linkUrl: val === '' ? null : val })}
        disabled={disabled}
        error={linkErr}
        errorKey={makeErrorDomKey(
          sectionId,
          `langItems.${item.id}.linkUrl`,
          lang
        )}
      />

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
    </div>
  );
}

export function BannerSlideEditor({
  section,
  lang,
  onLangChange,
  publishLangs = ['kr'],
  disabled,
  onChange,
  allocItemId,
  getError,
  errorLangs,
  sectionErrors,
  forceExpand,
}: BlockEditorProps<BannerSlideSection>) {
  const maxCountId = useId();
  const intervalId = useId();
  const maxCountErr = getError('maxCount', null);
  const intervalErr = getError('intervalSec', null);

  const normalizedLangItems = normalizeLangItems(section.langItems);

  const updateItem = (
    targetLang: LangCd,
    itemId: string,
    patch: Partial<BannerItem>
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

  return (
    <div className="pge-block-editor-stack">
      <div className="sys-form-table">
        <FieldRow
          label="최대 개수"
          htmlFor={maxCountId}
          help="비우면 전체, 1~10"
          error={maxCountErr}
          errorKey={makeErrorDomKey(section.id, 'maxCount', null)}
        >
          <InputNumber<number>
            id={maxCountId}
            min={1}
            max={10}
            maxLength={2}
            step={1}
            precision={0}
            changeOnWheel={false}
            placeholder="전체"
            style={{ width: 120 }}
            value={section.maxCount}
            disabled={disabled}
            status={maxCountErr ? 'error' : undefined}
            onKeyDown={makePositiveIntKeyDown(10)}
            onChange={(val) =>
              onChange({
                ...section,
                maxCount:
                  typeof val === 'number' && !Number.isNaN(val) ? val : null,
              })
            }
          />
        </FieldRow>

        <FieldRow label="자동 넘김">
          <Radio.Group
            aria-label="자동 넘김"
            value={section.autoplay}
            disabled={disabled}
            onChange={(e) =>
              onChange({ ...section, autoplay: Boolean(e.target.value) })
            }
            options={[
              { label: '예', value: true },
              { label: '아니오', value: false },
            ]}
          />
        </FieldRow>

        <FieldRow
          label="넘김 간격(초)"
          htmlFor={intervalId}
          help="3~10초"
          error={intervalErr}
          errorKey={makeErrorDomKey(section.id, 'intervalSec', null)}
        >
          <InputNumber<number>
            id={intervalId}
            min={3}
            max={10}
            maxLength={2}
            step={1}
            precision={0}
            changeOnWheel={false}
            style={{ width: 120 }}
            value={section.intervalSec}
            disabled={disabled}
            status={intervalErr ? 'error' : undefined}
            onKeyDown={makePositiveIntKeyDown(10)}
            onChange={(val) => {
              if (typeof val === 'number' && !Number.isNaN(val)) {
                onChange({ ...section, intervalSec: val });
              }
            }}
          />
        </FieldRow>
      </div>

      <LangItemList<BannerItem>
        langItems={normalizedLangItems}
        publishLangs={publishLangs}
        activeLang={lang}
        onActiveLangChange={(nextLang) => onLangChange?.(nextLang)}
        disabled={disabled}
        max={BANNER_ITEM_MAX}
        requirePeriod
        itemPrefix="배너"
        actionSubject="배너"
        emptyPeriodLabel="기간 없음"
        addButtonLabel="배너 추가"
        emptyMessage={BANNER_EMPTY_MSG}
        deleteConfirmMessage={BANNER_DELETE_CONFIRM_MSG}
        getTitle={(item) => item.name}
        onChange={(nextLangItems) =>
          onChange({
            ...section,
            langItems: nextLangItems,
          })
        }
        onAdd={() => createBannerItem(allocItemId())}
        errorLangs={errorLangs}
        sectionErrors={sectionErrors}
        forceExpand={forceExpand}
        renderBody={(item, _idx, itemLang) => (
          <BannerItemFields
            sectionId={section.id}
            lang={itemLang}
            item={item}
            disabled={disabled}
            getError={getError}
            onPatch={(patch) => updateItem(itemLang, item.id, patch)}
          />
        )}
      />
    </div>
  );
}
